
ALTER TABLE public.prescriptions
ADD COLUMN IF NOT EXISTS dispensing_status TEXT NOT NULL DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS dispensed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS dispensed_by UUID;

ALTER TABLE public.pharmacy_stock_batches
ADD COLUMN IF NOT EXISTS notes TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'prescriptions_dispensing_status_check'
          AND conrelid = 'public.prescriptions'::regclass
    ) THEN
        ALTER TABLE public.prescriptions
        ADD CONSTRAINT prescriptions_dispensing_status_check
        CHECK (dispensing_status IN ('pending', 'dispensed'));
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_prescriptions_dispensing_queue
ON public.prescriptions (
    hospital_id,
    dispensing_status,
    issued_at
)
WHERE prescription_status = 'issued';

CREATE INDEX IF NOT EXISTS idx_prescription_items_prescription
ON public.prescription_items (prescription_id);

CREATE OR REPLACE FUNCTION public.dispense_prescription_atomic(
    p_hospital_id UUID,
    p_prescription_id UUID,
    p_performed_by UUID,
    p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prescription RECORD;
    v_patient RECORD;
    v_item RECORD;
    v_medicine RECORD;
    v_batch RECORD;
    v_remaining NUMERIC;
    v_take NUMERIC;
    v_allocations JSONB := '[]'::JSONB;
    v_item_allocations JSONB;
    v_total_items INTEGER := 0;
    v_total_quantity NUMERIC := 0;
BEGIN
    IF p_hospital_id IS NULL
       OR p_prescription_id IS NULL
       OR p_performed_by IS NULL THEN
        RAISE EXCEPTION 'Hospital, prescription and dispensing user are required';
    END IF;

    SELECT *
    INTO v_prescription
    FROM public.prescriptions
    WHERE id = p_prescription_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Prescription was not found in this hospital';
    END IF;

    IF v_prescription.prescription_status <> 'issued' THEN
        RAISE EXCEPTION 'Only issued prescriptions can be dispensed';
    END IF;

    IF v_prescription.dispensing_status = 'dispensed' THEN
        RAISE EXCEPTION 'This prescription has already been dispensed';
    END IF;

    IF v_prescription.valid_until IS NOT NULL
       AND v_prescription.valid_until < CURRENT_DATE THEN
        RAISE EXCEPTION 'This prescription has expired';
    END IF;

    SELECT id, hospital_id, patient_status
    INTO v_patient
    FROM public.patients
    WHERE id = v_prescription.patient_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Prescription patient does not belong to this hospital';
    END IF;

    IF v_patient.patient_status <> 'active' THEN
        RAISE EXCEPTION 'The patient account is not active';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.prescription_items
        WHERE prescription_id = p_prescription_id
    ) THEN
        RAISE EXCEPTION 'Prescription has no medicine items';
    END IF;

    FOR v_item IN
        SELECT *
        FROM public.prescription_items
        WHERE prescription_id = p_prescription_id
        ORDER BY created_at, id
        FOR UPDATE
    LOOP
        v_total_items := v_total_items + 1;

        IF v_item.medicine_id IS NULL THEN
            RAISE EXCEPTION
                'Prescription item % is not linked to a pharmacy medicine',
                v_item.id;
        END IF;

        IF v_item.quantity IS NULL OR v_item.quantity <= 0 THEN
            RAISE EXCEPTION
                'Prescription item % has an invalid quantity',
                v_item.id;
        END IF;

        SELECT id, hospital_id, is_active
        INTO v_medicine
        FROM public.pharmacy_medicines
        WHERE id = v_item.medicine_id
          AND hospital_id = p_hospital_id
        FOR UPDATE;

        IF NOT FOUND OR v_medicine.is_active IS NOT TRUE THEN
            RAISE EXCEPTION
                'Medicine for prescription item % is unavailable in this hospital',
                v_item.id;
        END IF;

        v_remaining := v_item.quantity;
        v_item_allocations := '[]'::JSONB;

        FOR v_batch IN
            SELECT
                id,
                medicine_id,
                batch_number,
                quantity_available,
                expiry_date
            FROM public.pharmacy_stock_batches
            WHERE hospital_id = p_hospital_id
              AND medicine_id = v_item.medicine_id
              AND quantity_available > 0
              AND (
                  expiry_date IS NULL
                  OR expiry_date >= CURRENT_DATE
              )
            ORDER BY
                expiry_date ASC NULLS LAST,
                received_at ASC,
                id ASC
            FOR UPDATE
        LOOP
            EXIT WHEN v_remaining <= 0;

            v_take := LEAST(
                v_remaining,
                v_batch.quantity_available
            );

            UPDATE public.pharmacy_stock_batches
            SET quantity_available = quantity_available - v_take
            WHERE id = v_batch.id
              AND hospital_id = p_hospital_id
              AND quantity_available >= v_take;

            IF NOT FOUND THEN
                RAISE EXCEPTION
                    'Stock changed while dispensing medicine %',
                    v_item.medicine_name;
            END IF;

            INSERT INTO public.pharmacy_stock_movements (
                hospital_id,
                medicine_id,
                batch_id,
                movement_type,
                quantity,
                reference_type,
                reference_id,
                notes,
                performed_by
            )
            VALUES (
                p_hospital_id,
                v_item.medicine_id,
                v_batch.id,
                'dispensed',
                v_take,
                'prescription_item',
                v_item.id,
                COALESCE(
                    NULLIF(TRIM(p_notes), ''),
                    'Prescription ' || v_prescription.prescription_number
                ),
                p_performed_by
            );

            v_item_allocations :=
                v_item_allocations ||
                jsonb_build_array(
                    jsonb_build_object(
                        'batch_id', v_batch.id,
                        'batch_number', v_batch.batch_number,
                        'quantity', v_take,
                        'expiry_date', v_batch.expiry_date
                    )
                );

            v_remaining := v_remaining - v_take;
            v_total_quantity := v_total_quantity + v_take;
        END LOOP;

        IF v_remaining > 0 THEN
            RAISE EXCEPTION
                'Insufficient unexpired stock for %: short by %',
                v_item.medicine_name,
                v_remaining;
        END IF;

        v_allocations :=
            v_allocations ||
            jsonb_build_array(
                jsonb_build_object(
                    'prescription_item_id', v_item.id,
                    'medicine_id', v_item.medicine_id,
                    'medicine_name', v_item.medicine_name,
                    'prescribed_quantity', v_item.quantity,
                    'allocations', v_item_allocations
                )
            );
    END LOOP;

    UPDATE public.prescriptions
    SET
        dispensing_status = 'dispensed',
        dispensed_at = NOW(),
        dispensed_by = p_performed_by,
        updated_at = NOW()
    WHERE id = p_prescription_id
      AND hospital_id = p_hospital_id
      AND prescription_status = 'issued'
      AND dispensing_status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Prescription dispensing status could not be updated';
    END IF;

    RETURN jsonb_build_object(
        'prescription_id', p_prescription_id,
        'prescription_number', v_prescription.prescription_number,
        'patient_id', v_prescription.patient_id,
        'dispensing_status', 'dispensed',
        'dispensed_at', NOW(),
        'dispensed_by', p_performed_by,
        'total_items', v_total_items,
        'total_quantity', v_total_quantity,
        'items', v_allocations
    );
END;
$$;

REVOKE ALL ON FUNCTION public.dispense_prescription_atomic(
    UUID, UUID, UUID, TEXT
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.dispense_prescription_atomic(
    UUID, UUID, UUID, TEXT
) TO service_role;
