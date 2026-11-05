
CREATE TABLE IF NOT EXISTS public.pharmacy_medicines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    medicine_code TEXT NOT NULL,
    medicine_name TEXT NOT NULL,
    generic_name TEXT,
    brand_name TEXT,
    strength TEXT,
    dosage_form TEXT,
    route TEXT,
    unit_of_measure TEXT NOT NULL DEFAULT 'unit',
    reorder_level NUMERIC(12,2) NOT NULL DEFAULT 10,
    requires_prescription BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    description TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_medicines_code_unique
        UNIQUE (hospital_id, medicine_code),

    CONSTRAINT pharmacy_medicines_reorder_check
        CHECK (reorder_level >= 0)
);

CREATE TABLE IF NOT EXISTS public.pharmacy_suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    supplier_name TEXT NOT NULL,
    contact_person TEXT,
    phone TEXT,
    email TEXT,
    address TEXT,
    supplier_status TEXT NOT NULL DEFAULT 'active',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_suppliers_status_check
        CHECK (supplier_status IN ('active', 'inactive'))
);

CREATE TABLE IF NOT EXISTS public.pharmacy_stock_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    medicine_id UUID NOT NULL REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT,
    supplier_id UUID REFERENCES public.pharmacy_suppliers(id) ON DELETE RESTRICT,
    batch_number TEXT NOT NULL,
    quantity_received NUMERIC(12,2) NOT NULL,
    quantity_available NUMERIC(12,2) NOT NULL,
    expiry_date DATE,
    purchase_price NUMERIC(12,2) NOT NULL DEFAULT 0,
    selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    received_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_stock_batch_unique
        UNIQUE (hospital_id, medicine_id, batch_number),

    CONSTRAINT pharmacy_stock_received_check
        CHECK (quantity_received > 0),

    CONSTRAINT pharmacy_stock_available_check
        CHECK (
            quantity_available >= 0
            AND quantity_available <= quantity_received
        ),

    CONSTRAINT pharmacy_stock_price_check
        CHECK (purchase_price >= 0 AND selling_price >= 0)
);

CREATE TABLE IF NOT EXISTS public.pharmacy_stock_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    medicine_id UUID NOT NULL REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT,
    batch_id UUID REFERENCES public.pharmacy_stock_batches(id) ON DELETE RESTRICT,
    movement_type TEXT NOT NULL,
    quantity NUMERIC(12,2) NOT NULL,
    reference_type TEXT,
    reference_id UUID,
    notes TEXT,
    performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_stock_movement_type_check
        CHECK (
            movement_type IN (
                'stock_received',
                'dispensed',
                'adjustment_in',
                'adjustment_out'
            )
        ),

    CONSTRAINT pharmacy_stock_movement_quantity_check
        CHECK (quantity > 0)
);

ALTER TABLE public.prescription_items
    ADD COLUMN IF NOT EXISTS medicine_id UUID
    REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_pharmacy_medicines_hospital
    ON public.pharmacy_medicines(hospital_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_medicines_name
    ON public.pharmacy_medicines(hospital_id, medicine_name);

CREATE INDEX IF NOT EXISTS idx_pharmacy_suppliers_hospital
    ON public.pharmacy_suppliers(hospital_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_medicine
    ON public.pharmacy_stock_batches(hospital_id, medicine_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_expiry
    ON public.pharmacy_stock_batches(expiry_date);

CREATE INDEX IF NOT EXISTS idx_pharmacy_movements_medicine
    ON public.pharmacy_stock_movements(hospital_id, medicine_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pharmacy_movements_batch
    ON public.pharmacy_stock_movements(batch_id);

CREATE INDEX IF NOT EXISTS idx_prescription_items_medicine
    ON public.prescription_items(medicine_id);

CREATE OR REPLACE VIEW public.pharmacy_medicine_stock AS
SELECT
    m.id AS medicine_id,
    m.hospital_id,
    m.medicine_code,
    m.medicine_name,
    m.generic_name,
    m.brand_name,
    m.strength,
    m.dosage_form,
    m.unit_of_measure,
    m.reorder_level,
    m.is_active,
    COALESCE(
        SUM(
            CASE
                WHEN b.expiry_date IS NULL OR b.expiry_date >= CURRENT_DATE
                THEN b.quantity_available
                ELSE 0
            END
        ),
        0
    ) AS available_stock,
    COALESCE(
        SUM(
            CASE
                WHEN b.expiry_date IS NOT NULL
                 AND b.expiry_date < CURRENT_DATE
                THEN b.quantity_available
                ELSE 0
            END
        ),
        0
    ) AS expired_stock
FROM public.pharmacy_medicines m
LEFT JOIN public.pharmacy_stock_batches b
    ON b.medicine_id = m.id
   AND b.hospital_id = m.hospital_id
GROUP BY
    m.id,
    m.hospital_id,
    m.medicine_code,
    m.medicine_name,
    m.generic_name,
    m.brand_name,
    m.strength,
    m.dosage_form,
    m.unit_of_measure,
    m.reorder_level,
    m.is_active;

ALTER TABLE public.pharmacy_medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_stock_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_stock_movements ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.receive_pharmacy_stock(
    p_hospital_id UUID,
    p_medicine_id UUID,
    p_supplier_id UUID,
    p_batch_number TEXT,
    p_quantity NUMERIC,
    p_expiry_date DATE,
    p_purchase_price NUMERIC,
    p_selling_price NUMERIC,
    p_performed_by UUID,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_batch_id UUID;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Received quantity must be greater than zero';
    END IF;

    IF p_batch_number IS NULL OR length(trim(p_batch_number)) = 0 THEN
        RAISE EXCEPTION 'Batch number is required';
    END IF;

    IF p_purchase_price IS NULL OR p_purchase_price < 0
       OR p_selling_price IS NULL OR p_selling_price < 0 THEN
        RAISE EXCEPTION 'Prices cannot be negative';
    END IF;

    IF p_expiry_date IS NOT NULL AND p_expiry_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'Cannot receive an already expired batch';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.pharmacy_medicines
        WHERE id = p_medicine_id
          AND hospital_id = p_hospital_id
          AND is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'Active medicine not found in this hospital';
    END IF;

    IF p_supplier_id IS NOT NULL AND NOT EXISTS (
        SELECT 1
        FROM public.pharmacy_suppliers
        WHERE id = p_supplier_id
          AND hospital_id = p_hospital_id
          AND supplier_status = 'active'
    ) THEN
        RAISE EXCEPTION 'Active supplier not found in this hospital';
    END IF;

    INSERT INTO public.pharmacy_stock_batches (
        hospital_id,
        medicine_id,
        supplier_id,
        batch_number,
        quantity_received,
        quantity_available,
        expiry_date,
        purchase_price,
        selling_price,
        received_by,
        notes
    )
    VALUES (
        p_hospital_id,
        p_medicine_id,
        p_supplier_id,
        trim(p_batch_number),
        p_quantity,
        p_quantity,
        p_expiry_date,
        p_purchase_price,
        p_selling_price,
        p_performed_by,
        p_notes
    )
    RETURNING id INTO v_batch_id;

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
        p_medicine_id,
        v_batch_id,
        'stock_received',
        p_quantity,
        'stock_batch',
        v_batch_id,
        p_notes,
        p_performed_by
    );

    RETURN v_batch_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispense_pharmacy_stock(
    p_hospital_id UUID,
    p_batch_id UUID,
    p_prescription_item_id UUID,
    p_quantity NUMERIC,
    p_performed_by UUID,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_batch RECORD;
    v_item RECORD;
    v_prescription RECORD;
    v_already_dispensed NUMERIC;
    v_movement_id UUID;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Dispensed quantity must be greater than zero';
    END IF;

    SELECT *
    INTO v_batch
    FROM public.pharmacy_stock_batches
    WHERE id = p_batch_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Stock batch not found';
    END IF;

    IF v_batch.expiry_date IS NOT NULL
       AND v_batch.expiry_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'Cannot dispense expired stock';
    END IF;

    IF v_batch.quantity_available < p_quantity THEN
        RAISE EXCEPTION 'Insufficient available stock';
    END IF;

    SELECT
        pi.id,
        pi.prescription_id,
        pi.medicine_id,
        pi.quantity
    INTO v_item
    FROM public.prescription_items pi
    WHERE pi.id = p_prescription_item_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Prescription item not found';
    END IF;

    IF v_item.medicine_id IS NULL THEN
        RAISE EXCEPTION 'Prescription item has not been linked to a pharmacy medicine';
    END IF;

    IF v_item.medicine_id <> v_batch.medicine_id THEN
        RAISE EXCEPTION 'Selected batch does not match the prescribed medicine';
    END IF;

    SELECT
        p.id,
        p.hospital_id,
        p.prescription_status
    INTO v_prescription
    FROM public.prescriptions p
    WHERE p.id = v_item.prescription_id;

    IF NOT FOUND OR v_prescription.hospital_id <> p_hospital_id THEN
        RAISE EXCEPTION 'Prescription does not belong to this hospital';
    END IF;

    IF v_prescription.prescription_status <> 'issued' THEN
        RAISE EXCEPTION 'Only issued prescriptions can be dispensed';
    END IF;

    SELECT COALESCE(SUM(sm.quantity), 0)
    INTO v_already_dispensed
    FROM public.pharmacy_stock_movements sm
    WHERE sm.reference_type = 'prescription_item'
      AND sm.reference_id = p_prescription_item_id
      AND sm.movement_type = 'dispensed';

    IF v_already_dispensed + p_quantity > v_item.quantity THEN
        RAISE EXCEPTION 'Dispensed quantity exceeds prescribed quantity';
    END IF;

    UPDATE public.pharmacy_stock_batches
    SET quantity_available = quantity_available - p_quantity
    WHERE id = p_batch_id;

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
        v_batch.medicine_id,
        p_batch_id,
        'dispensed',
        p_quantity,
        'prescription_item',
        p_prescription_item_id,
        p_notes,
        p_performed_by
    )
    RETURNING id INTO v_movement_id;

    RETURN v_movement_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.adjust_pharmacy_stock(
    p_hospital_id UUID,
    p_batch_id UUID,
    p_quantity NUMERIC,
    p_direction TEXT,
    p_reason TEXT,
    p_performed_by UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_batch RECORD;
    v_movement_id UUID;
    v_movement_type TEXT;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Adjustment quantity must be greater than zero';
    END IF;

    IF p_direction NOT IN ('in', 'out') THEN
        RAISE EXCEPTION 'Direction must be in or out';
    END IF;

    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
        RAISE EXCEPTION 'Adjustment reason is required';
    END IF;

    SELECT *
    INTO v_batch
    FROM public.pharmacy_stock_batches
    WHERE id = p_batch_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Stock batch not found';
    END IF;

    IF p_direction = 'out' THEN
        IF v_batch.quantity_available < p_quantity THEN
            RAISE EXCEPTION 'Adjustment exceeds available stock';
        END IF;

        UPDATE public.pharmacy_stock_batches
        SET quantity_available = quantity_available - p_quantity
        WHERE id = p_batch_id;

        v_movement_type := 'adjustment_out';
    ELSE
        UPDATE public.pharmacy_stock_batches
        SET
            quantity_available = quantity_available + p_quantity,
            quantity_received = quantity_received + p_quantity
        WHERE id = p_batch_id;

        v_movement_type := 'adjustment_in';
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
        v_batch.medicine_id,
        p_batch_id,
        v_movement_type,
        p_quantity,
        'stock_adjustment',
        p_batch_id,
        trim(p_reason),
        p_performed_by
    )
    RETURNING id INTO v_movement_id;

    RETURN v_movement_id;
END;
$$;

REVOKE ALL ON FUNCTION public.receive_pharmacy_stock(
    UUID, UUID, UUID, TEXT, NUMERIC, DATE, NUMERIC, NUMERIC, UUID, TEXT
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.dispense_pharmacy_stock(
    UUID, UUID, UUID, NUMERIC, UUID, TEXT
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.adjust_pharmacy_stock(
    UUID, UUID, NUMERIC, TEXT, TEXT, UUID
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.receive_pharmacy_stock(
    UUID, UUID, UUID, TEXT, NUMERIC, DATE, NUMERIC, NUMERIC, UUID, TEXT
) TO service_role;

GRANT EXECUTE ON FUNCTION public.dispense_pharmacy_stock(
    UUID, UUID, UUID, NUMERIC, UUID, TEXT
) TO service_role;

GRANT EXECUTE ON FUNCTION public.adjust_pharmacy_stock(
    UUID, UUID, NUMERIC, TEXT, TEXT, UUID
) TO service_role;
