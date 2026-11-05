
CREATE TABLE IF NOT EXISTS public.pharmacy_medicines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    medicine_code TEXT NOT NULL,
    generic_name TEXT NOT NULL,
    brand_name TEXT,
    strength TEXT,
    dosage_form TEXT NOT NULL,
    unit_of_measure TEXT NOT NULL DEFAULT 'unit',
    reorder_level NUMERIC(12,2) NOT NULL DEFAULT 10,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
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
    tax_registration_number TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pharmacy_stock_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    medicine_id UUID NOT NULL REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT,
    supplier_id UUID REFERENCES public.pharmacy_suppliers(id) ON DELETE RESTRICT,
    batch_number TEXT NOT NULL,
    quantity_received NUMERIC(12,2) NOT NULL,
    quantity_available NUMERIC(12,2) NOT NULL,
    unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
    expiry_date DATE,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    received_by UUID REFERENCES public.hospital_memberships(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_stock_batch_quantity_check
        CHECK (
            quantity_received > 0
            AND quantity_available >= 0
            AND quantity_available <= quantity_received
        ),

    CONSTRAINT pharmacy_stock_batch_cost_check
        CHECK (unit_cost >= 0),

    CONSTRAINT pharmacy_stock_batch_unique
        UNIQUE (hospital_id, medicine_id, batch_number)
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
    performed_by UUID REFERENCES public.hospital_memberships(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_stock_movement_type_check
        CHECK (
            movement_type IN (
                'stock_received',
                'dispensed',
                'adjustment_in',
                'adjustment_out',
                'returned',
                'expired',
                'damaged'
            )
        ),

    CONSTRAINT pharmacy_stock_movement_quantity_check
        CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS public.pharmacy_dispenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    prescription_id UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE RESTRICT,
    prescription_item_id UUID NOT NULL REFERENCES public.prescription_items(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
    medicine_id UUID NOT NULL REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT,
    batch_id UUID NOT NULL REFERENCES public.pharmacy_stock_batches(id) ON DELETE RESTRICT,
    quantity_dispensed NUMERIC(12,2) NOT NULL,
    dispensed_by UUID NOT NULL REFERENCES public.hospital_memberships(id) ON DELETE RESTRICT,
    notes TEXT,
    dispensed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT pharmacy_dispense_quantity_check
        CHECK (quantity_dispensed > 0)
);

ALTER TABLE public.prescription_items
    ADD COLUMN IF NOT EXISTS medicine_id UUID
    REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_pharmacy_medicines_hospital
    ON public.pharmacy_medicines(hospital_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_medicines_name
    ON public.pharmacy_medicines(hospital_id, generic_name);

CREATE INDEX IF NOT EXISTS idx_pharmacy_suppliers_hospital
    ON public.pharmacy_suppliers(hospital_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_medicine
    ON public.pharmacy_stock_batches(hospital_id, medicine_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_expiry
    ON public.pharmacy_stock_batches(hospital_id, expiry_date);

CREATE INDEX IF NOT EXISTS idx_pharmacy_movements_medicine
    ON public.pharmacy_stock_movements(hospital_id, medicine_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pharmacy_dispenses_prescription
    ON public.pharmacy_dispenses(prescription_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_dispenses_patient
    ON public.pharmacy_dispenses(hospital_id, patient_id, dispensed_at DESC);

ALTER TABLE public.pharmacy_medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_stock_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_dispenses ENABLE ROW LEVEL SECURITY;

INSERT INTO public.permissions (code, name, description)
VALUES
    ('pharmacy.view', 'View pharmacy', 'View medicines, suppliers and pharmacy stock'),
    ('pharmacy.stock.manage', 'Manage pharmacy stock', 'Receive, adjust and manage pharmacy stock')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code IN ('pharmacist', 'hospital_admin')
AND p.code IN ('pharmacy.view', 'pharmacy.manage', 'pharmacy.stock.manage')
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'pharmacist'
AND p.code = 'prescriptions.dispense'
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.receive_pharmacy_stock(
    p_hospital_id UUID,
    p_medicine_id UUID,
    p_supplier_id UUID,
    p_batch_number TEXT,
    p_quantity NUMERIC,
    p_unit_cost NUMERIC,
    p_expiry_date DATE,
    p_received_by UUID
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
        RAISE EXCEPTION 'Quantity must be greater than zero';
    END IF;

    IF p_unit_cost IS NULL OR p_unit_cost < 0 THEN
        RAISE EXCEPTION 'Unit cost cannot be negative';
    END IF;

    IF p_batch_number IS NULL OR length(trim(p_batch_number)) = 0 THEN
        RAISE EXCEPTION 'Batch number is required';
    END IF;

    IF p_expiry_date IS NOT NULL AND p_expiry_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'Cannot receive an expired batch';
    END IF;

    PERFORM 1
    FROM public.pharmacy_medicines
    WHERE id = p_medicine_id
      AND hospital_id = p_hospital_id
      AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active medicine not found in this hospital';
    END IF;

    IF p_supplier_id IS NOT NULL THEN
        PERFORM 1
        FROM public.pharmacy_suppliers
        WHERE id = p_supplier_id
          AND hospital_id = p_hospital_id
          AND is_active = TRUE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Active supplier not found in this hospital';
        END IF;
    END IF;

    INSERT INTO public.pharmacy_stock_batches (
        hospital_id,
        medicine_id,
        supplier_id,
        batch_number,
        quantity_received,
        quantity_available,
        unit_cost,
        expiry_date,
        received_by
    )
    VALUES (
        p_hospital_id,
        p_medicine_id,
        p_supplier_id,
        trim(p_batch_number),
        p_quantity,
        p_quantity,
        p_unit_cost,
        p_expiry_date,
        p_received_by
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
        p_received_by
    );

    RETURN v_batch_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispense_pharmacy_stock(
    p_hospital_id UUID,
    p_prescription_id UUID,
    p_prescription_item_id UUID,
    p_batch_id UUID,
    p_quantity NUMERIC,
    p_dispensed_by UUID,
    p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prescription RECORD;
    v_item RECORD;
    v_batch RECORD;
    v_dispensed NUMERIC;
    v_dispense_id UUID;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'Dispensing quantity must be greater than zero';
    END IF;

    SELECT *
    INTO v_prescription
    FROM public.prescriptions
    WHERE id = p_prescription_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND OR v_prescription.prescription_status <> 'issued' THEN
        RAISE EXCEPTION 'Issued prescription not found';
    END IF;

    SELECT *
    INTO v_item
    FROM public.prescription_items
    WHERE id = p_prescription_item_id
      AND prescription_id = p_prescription_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Prescription item not found';
    END IF;

    IF v_item.medicine_id IS NULL THEN
        RAISE EXCEPTION 'Prescription item must be linked to a pharmacy medicine';
    END IF;

    SELECT *
    INTO v_batch
    FROM public.pharmacy_stock_batches
    WHERE id = p_batch_id
      AND hospital_id = p_hospital_id
      AND medicine_id = v_item.medicine_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Matching stock batch not found';
    END IF;

    IF v_batch.expiry_date IS NOT NULL
       AND v_batch.expiry_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'This stock batch has expired';
    END IF;

    IF v_batch.quantity_available < p_quantity THEN
        RAISE EXCEPTION 'Insufficient stock in selected batch';
    END IF;

    SELECT COALESCE(SUM(quantity_dispensed), 0)
    INTO v_dispensed
    FROM public.pharmacy_dispenses
    WHERE prescription_item_id = p_prescription_item_id;

    IF v_dispensed + p_quantity > v_item.quantity THEN
        RAISE EXCEPTION 'Dispensing quantity exceeds prescribed quantity';
    END IF;

    UPDATE public.pharmacy_stock_batches
    SET quantity_available = quantity_available - p_quantity
    WHERE id = p_batch_id;

    INSERT INTO public.pharmacy_dispenses (
        hospital_id,
        prescription_id,
        prescription_item_id,
        patient_id,
        medicine_id,
        batch_id,
        quantity_dispensed,
        dispensed_by,
        notes
    )
    VALUES (
        p_hospital_id,
        p_prescription_id,
        p_prescription_item_id,
        v_prescription.patient_id,
        v_item.medicine_id,
        p_batch_id,
        p_quantity,
        p_dispensed_by,
        p_notes
    )
    RETURNING id INTO v_dispense_id;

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
        p_batch_id,
        'dispensed',
        p_quantity,
        'prescription',
        p_prescription_id,
        p_notes,
        p_dispensed_by
    );

    RETURN v_dispense_id;
END;
$$;
