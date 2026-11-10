
CREATE OR REPLACE FUNCTION public.dispense_prescription_atomic(
    p_hospital_id uuid,
    p_prescription_id uuid,
    p_performed_by uuid,
    p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_prescription RECORD;
    v_patient RECORD;
    v_membership RECORD;
    v_medical_record RECORD;
    v_appointment RECORD;
    v_item RECORD;
    v_medicine RECORD;
    v_batch RECORD;

    v_remaining NUMERIC;
    v_take NUMERIC;
    v_item_total NUMERIC;
    v_line_total NUMERIC;
    v_unit_price NUMERIC;
    v_total_amount NUMERIC := 0;
    v_total_quantity NUMERIC := 0;
    v_total_items INTEGER := 0;

    v_allocations JSONB := '[]'::JSONB;
    v_item_allocations JSONB;

    v_invoice_id UUID;
    v_invoice_number TEXT;
    v_dispensed_at TIMESTAMPTZ := NOW();
BEGIN
    -- 1. Validate required parameters.
    IF p_hospital_id IS NULL
       OR p_prescription_id IS NULL
       OR p_performed_by IS NULL THEN
        RAISE EXCEPTION
            'Hospital, prescription and dispensing user are required';
    END IF;

    -- 2. Validate active pharmacist membership.
    SELECT
        hm.id,
        hm.hospital_id,
        hm.user_id,
        hm.membership_status,
        r.code AS role_code,
        r.role_scope
    INTO v_membership
    FROM public.hospital_memberships hm
    JOIN public.roles r ON r.id = hm.role_id
    WHERE hm.id = p_performed_by
      AND hm.hospital_id = p_hospital_id
    FOR UPDATE OF hm;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Pharmacist membership was not found in this hospital';
    END IF;

    IF v_membership.membership_status <> 'active' THEN
        RAISE EXCEPTION
            'Only active hospital members can dispense prescriptions';
    END IF;

    IF v_membership.role_code <> 'pharmacist'
       OR v_membership.role_scope <> 'hospital' THEN
        RAISE EXCEPTION
            'Only an authorized hospital pharmacist can dispense prescriptions';
    END IF;

    -- 3. Lock and validate prescription.
    SELECT *
    INTO v_prescription
    FROM public.prescriptions
    WHERE id = p_prescription_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Prescription was not found in this hospital';
    END IF;

    IF v_prescription.prescription_status <> 'issued' THEN
        RAISE EXCEPTION
            'Only issued prescriptions can be dispensed';
    END IF;

    IF v_prescription.dispensing_status <> 'pending' THEN
        RAISE EXCEPTION
            'Prescription is not pending dispensing or has already been dispensed';
    END IF;

    IF v_prescription.valid_until IS NOT NULL
       AND v_prescription.valid_until < CURRENT_DATE THEN
        RAISE EXCEPTION 'This prescription has expired';
    END IF;

    -- 4. Lock and validate patient.
    SELECT
        id,
        hospital_id,
        profile_id,
        patient_status
    INTO v_patient
    FROM public.patients
    WHERE id = v_prescription.patient_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Prescription patient does not belong to this hospital';
    END IF;

    IF v_patient.patient_status <> 'active' THEN
        RAISE EXCEPTION 'The patient account is not active';
    END IF;

    -- 5. Validate finalized medical record.
    SELECT *
    INTO v_medical_record
    FROM public.medical_records
    WHERE id = v_prescription.medical_record_id
      AND hospital_id = p_hospital_id
      AND patient_id = v_patient.id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Prescription medical record was not found for this patient';
    END IF;

    IF v_medical_record.record_status <> 'finalized' THEN
        RAISE EXCEPTION
            'The doctor must finalize the medical record before dispensing';
    END IF;

    IF v_medical_record.appointment_id IS NULL THEN
        RAISE EXCEPTION
            'Medical record is not linked to an appointment';
    END IF;

    -- 6. Validate completed appointment and payment status.
    SELECT *
    INTO v_appointment
    FROM public.appointments
    WHERE id = v_medical_record.appointment_id
      AND hospital_id = p_hospital_id
      AND patient_id = v_patient.id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'The medical record appointment could not be verified';
    END IF;

    IF v_appointment.status <> 'completed' THEN
        RAISE EXCEPTION
            'The appointment must be completed before dispensing';
    END IF;

    IF v_appointment.payment_status <> 'paid' THEN
        RAISE EXCEPTION
            'The appointment consultation payment has not been completed';
    END IF;

    -- An appointment status alone is not proof of payment.
    IF NOT EXISTS (
        SELECT 1
        FROM public.payments pay
        WHERE pay.hospital_id = p_hospital_id
          AND pay.service_type = 'appointment'
          AND pay.service_reference_id = v_appointment.id
          AND pay.patient_profile_id = v_patient.profile_id
          AND pay.payment_status = 'paid'
          AND pay.paid_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION
            'No verified successful appointment payment was found';
    END IF;

    -- 7. Ensure prescription contains medicine items.
    IF NOT EXISTS (
        SELECT 1
        FROM public.prescription_items
        WHERE prescription_id = p_prescription_id
    ) THEN
        RAISE EXCEPTION
            'Prescription has no medicine items';
    END IF;

    -- 8. Prepare pharmacy invoice.
    -- UUID-based number avoids depending on an unknown invoice sequence.
    v_invoice_number :=
        'PH-' || UPPER(REPLACE(GEN_RANDOM_UUID()::TEXT, '-', ''));

    INSERT INTO public.invoices (
        hospital_id,
        patient_id,
        invoice_number,
        invoice_status,
        currency,
        subtotal,
        tax_amount,
        total_amount,
        amount_paid,
        balance_due,
        description,
        issued_at,
        created_by
    )
    VALUES (
        p_hospital_id,
        v_patient.id,
        v_invoice_number,
        'draft',
        'KES',
        0,
        0,
        0,
        0,
        0,
        'Pharmacy invoice for prescription ' ||
            v_prescription.prescription_number,
        NULL,
        v_membership.user_id
    )
    RETURNING id INTO v_invoice_id;

    -- 9. Process every prescribed medicine.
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
                'Medicine for prescription item % is unavailable',
                v_item.id;
        END IF;

        v_remaining := v_item.quantity;
        v_item_total := 0;
        v_item_allocations := '[]'::JSONB;

        -- FIFO: earliest expiry first, then earliest receipt.
        -- Expired stock is excluded.
        FOR v_batch IN
            SELECT
                id,
                medicine_id,
                batch_number,
                quantity_available,
                expiry_date,
                selling_price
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

            IF v_batch.selling_price IS NULL
               OR v_batch.selling_price < 0 THEN
                RAISE EXCEPTION
                    'Invalid selling price for stock batch %',
                    v_batch.batch_number;
            END IF;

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

            v_line_total := v_take * v_batch.selling_price;
            v_item_total := v_item_total + v_line_total;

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
                JSONB_BUILD_ARRAY(
                    JSONB_BUILD_OBJECT(
                        'batch_id', v_batch.id,
                        'batch_number', v_batch.batch_number,
                        'quantity', v_take,
                        'selling_price', v_batch.selling_price,
                        'line_total', v_line_total,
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

        -- Weighted average price reflects the actual batches dispensed.
        v_unit_price := v_item_total / v_item.quantity;

        -- 10. Add one itemized invoice row per prescribed medicine.
        INSERT INTO public.invoice_items (
            hospital_id,
            invoice_id,
            service_type,
            service_reference_id,
            description,
            quantity,
            unit_price,
            line_total
        )
        VALUES (
            p_hospital_id,
            v_invoice_id,
            'pharmacy',
            v_item.id,
            CONCAT_WS(
                ' ',
                v_item.medicine_name,
                v_item.strength
            ),
            v_item.quantity,
            v_unit_price,
            v_item_total
        );

        -- 11. Create patient medication record.
        INSERT INTO public.patient_medications (
            hospital_id,
            patient_id,
            prescription_id,
            prescription_item_id,
            doctor_membership_id,
            medicine_name,
            strength,
            dosage,
            route,
            frequency,
            instructions,
            start_date,
            end_date,
            quantity_prescribed,
            quantity_remaining,
            medication_status,
            reminder_enabled,
            created_by
        )
        VALUES (
            p_hospital_id,
            v_patient.id,
            p_prescription_id,
            v_item.id,
            v_prescription.doctor_membership_id,
            v_item.medicine_name,
            v_item.strength,
            v_item.dosage,
            v_item.route,
            v_item.frequency,
            v_item.instructions,
            CURRENT_DATE,
            CASE
                WHEN v_item.duration_days > 0
                THEN CURRENT_DATE + v_item.duration_days - 1
                ELSE NULL
            END,
            v_item.quantity,
            v_item.quantity,
            'active',
            FALSE,
            v_membership.user_id
        );

        v_total_amount := v_total_amount + v_item_total;

        v_allocations :=
            v_allocations ||
            JSONB_BUILD_ARRAY(
                JSONB_BUILD_OBJECT(
                    'prescription_item_id', v_item.id,
                    'medicine_id', v_item.medicine_id,
                    'medicine_name', v_item.medicine_name,
                    'prescribed_quantity', v_item.quantity,
                    'unit_price', v_unit_price,
                    'line_total', v_item_total,
                    'allocations', v_item_allocations
                )
            );
    END LOOP;

    -- 12. Finalize invoice as issued and fully outstanding.
    UPDATE public.invoices
    SET
        invoice_status = 'issued',
        subtotal = v_total_amount,
        tax_amount = 0,
        total_amount = v_total_amount,
        amount_paid = 0,
        balance_due = v_total_amount,
        issued_at = NOW(),
        updated_at = NOW()
    WHERE id = v_invoice_id
      AND hospital_id = p_hospital_id;

    -- 13. Mark prescription dispensed.
    UPDATE public.prescriptions
    SET
        dispensing_status = 'dispensed',
        dispensed_at = v_dispensed_at,
        dispensed_by = p_performed_by,
        updated_at = NOW()
    WHERE id = p_prescription_id
      AND hospital_id = p_hospital_id
      AND prescription_status = 'issued'
      AND dispensing_status = 'pending';

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Prescription dispensing status could not be updated';
    END IF;

    -- 14. Return complete dispensing and invoice details.
    RETURN JSONB_BUILD_OBJECT(
        'success', TRUE,
        'prescription_id', p_prescription_id,
        'prescription_number', v_prescription.prescription_number,
        'patient_id', v_patient.id,
        'dispensing_status', 'dispensed',
        'dispensed_at', v_dispensed_at,
        'dispensed_by', p_performed_by,
        'total_items', v_total_items,
        'total_quantity', v_total_quantity,
        'invoice', JSONB_BUILD_OBJECT(
            'invoice_id', v_invoice_id,
            'invoice_number', v_invoice_number,
            'currency', 'KES',
            'total_amount', v_total_amount,
            'amount_paid', 0,
            'balance_due', v_total_amount,
            'invoice_status', 'issued',
            'payment_status', 'unpaid'
        ),
        'items', v_allocations
    );
END;
$function$;

-- Keep the privileged function inaccessible to public and
-- authenticated users. The Flask backend uses service_role.

REVOKE EXECUTE
ON FUNCTION public.dispense_prescription_atomic(uuid, uuid, uuid, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE
ON FUNCTION public.dispense_prescription_atomic(uuid, uuid, uuid, text)
TO service_role;
