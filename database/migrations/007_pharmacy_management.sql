
-- ============================================================
-- 007_pharmacy_management.sql
-- Afya Smart V2
--
-- Pharmacy catalogue, inventory, stock receiving,
-- dispensing, stock adjustments and stock reporting.
--
-- Compatible with:
--   pharmacy_dispenses
--   pharmacy_medicines
--   pharmacy_stock_batches
--   pharmacy_stock_movements
--   pharmacy_suppliers
--   prescriptions
--   prescription_items
--
-- ============================================================


-- ============================================================
-- 1. PHARMACY CATALOGUE COLUMNS
-- ============================================================

ALTER TABLE public.pharmacy_medicines
ADD COLUMN IF NOT EXISTS medicine_name TEXT;

ALTER TABLE public.pharmacy_medicines
ADD COLUMN IF NOT EXISTS route TEXT DEFAULT 'oral';

ALTER TABLE public.pharmacy_stock_batches
ADD COLUMN IF NOT EXISTS selling_price NUMERIC(12,2) NOT NULL DEFAULT 0;


-- Populate medicine_name for existing catalogue records.

UPDATE public.pharmacy_medicines
SET medicine_name = COALESCE(
    NULLIF(TRIM(generic_name), ''),
    NULLIF(TRIM(brand_name), ''),
    NULLIF(TRIM(medicine_code), '')
)
WHERE medicine_name IS NULL
   OR TRIM(medicine_name) = '';


-- ============================================================
-- 2. PHARMACY DATA CONSTRAINTS
-- ============================================================

DO $$
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'pharmacy_medicines_reorder_level_check'
          AND conrelid = 'public.pharmacy_medicines'::regclass
    ) THEN

        ALTER TABLE public.pharmacy_medicines
        ADD CONSTRAINT pharmacy_medicines_reorder_level_check
        CHECK (reorder_level >= 0);

    END IF;


    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'pharmacy_stock_batches_selling_price_check'
          AND conrelid = 'public.pharmacy_stock_batches'::regclass
    ) THEN

        ALTER TABLE public.pharmacy_stock_batches
        ADD CONSTRAINT pharmacy_stock_batches_selling_price_check
        CHECK (selling_price >= 0);

    END IF;


    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'pharmacy_stock_batches_quantity_check'
          AND conrelid = 'public.pharmacy_stock_batches'::regclass
    ) THEN

        ALTER TABLE public.pharmacy_stock_batches
        ADD CONSTRAINT pharmacy_stock_batches_quantity_check
        CHECK (
            quantity_received >= 0
            AND quantity_available >= 0
            AND quantity_available <= quantity_received
        );

    END IF;

END;
$$;


-- ============================================================
-- 3. PERFORMANCE INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_pharmacy_medicines_hospital
ON public.pharmacy_medicines(hospital_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_medicines_name
ON public.pharmacy_medicines(medicine_name);

CREATE INDEX IF NOT EXISTS idx_pharmacy_suppliers_hospital
ON public.pharmacy_suppliers(hospital_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_medicine
ON public.pharmacy_stock_batches(hospital_id, medicine_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_batches_expiry
ON public.pharmacy_stock_batches(expiry_date);

CREATE INDEX IF NOT EXISTS idx_pharmacy_movements_medicine
ON public.pharmacy_stock_movements(hospital_id, medicine_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_movements_reference
ON public.pharmacy_stock_movements(reference_type, reference_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_dispenses_prescription
ON public.pharmacy_dispenses(hospital_id, prescription_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_dispenses_prescription_item
ON public.pharmacy_dispenses(prescription_item_id);

CREATE INDEX IF NOT EXISTS idx_pharmacy_dispenses_patient
ON public.pharmacy_dispenses(hospital_id, patient_id);


-- ============================================================
-- 4. PHARMACY MEDICINE STOCK VIEW
-- ============================================================

CREATE OR REPLACE VIEW public.pharmacy_medicine_stock AS

SELECT
    m.id AS medicine_id,
    m.hospital_id,
    m.medicine_code,

    COALESCE(
        NULLIF(TRIM(m.medicine_name), ''),
        NULLIF(TRIM(m.generic_name), ''),
        NULLIF(TRIM(m.brand_name), ''),
        m.medicine_code
    ) AS medicine_name,

    m.generic_name,
    m.brand_name,
    m.strength,
    m.dosage_form,
    m.unit_of_measure,
    m.reorder_level,
    m.is_active,

    COALESCE(
        SUM(b.quantity_available)
        FILTER (
            WHERE b.expiry_date IS NULL
               OR b.expiry_date >= CURRENT_DATE
        ),
        0
    ) AS available_stock,

    COALESCE(
        SUM(b.quantity_available)
        FILTER (
            WHERE b.expiry_date < CURRENT_DATE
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


-- Ensure the view respects the querying user's RLS policies.
ALTER VIEW public.pharmacy_medicine_stock
SET (security_invoker = true);


-- ============================================================
-- 5. RECEIVE PHARMACY STOCK
-- ============================================================

CREATE OR REPLACE FUNCTION public.receive_pharmacy_stock(
    p_hospital_id UUID,
    p_medicine_id UUID,
    p_supplier_id UUID,
    p_batch_number TEXT,
    p_quantity NUMERIC,
    p_unit_cost NUMERIC,
    p_selling_price NUMERIC,
    p_expiry_date DATE,
    p_received_by UUID,
    p_notes TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$

DECLARE
    v_batch_id UUID;
    v_medicine_active BOOLEAN;
    v_supplier_active BOOLEAN;

BEGIN

    IF p_hospital_id IS NULL
       OR p_medicine_id IS NULL THEN

        RAISE EXCEPTION
            'Hospital and medicine are required';

    END IF;


    IF p_quantity IS NULL OR p_quantity <= 0 THEN

        RAISE EXCEPTION
            'Received quantity must be greater than zero';

    END IF;


    IF p_unit_cost IS NULL OR p_unit_cost < 0 THEN

        RAISE EXCEPTION
            'Unit cost cannot be negative';

    END IF;


    IF p_selling_price IS NULL OR p_selling_price < 0 THEN

        RAISE EXCEPTION
            'Selling price cannot be negative';

    END IF;


    IF p_batch_number IS NULL
       OR TRIM(p_batch_number) = '' THEN

        RAISE EXCEPTION
            'Batch number is required';

    END IF;


    IF p_expiry_date IS NOT NULL
       AND p_expiry_date < CURRENT_DATE THEN

        RAISE EXCEPTION
            'Cannot receive an already expired batch';

    END IF;


    -- Validate the receiving staff membership.

    IF p_received_by IS NOT NULL
       AND NOT EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            WHERE hm.id = p_received_by
              AND hm.hospital_id = p_hospital_id
       ) THEN

        RAISE EXCEPTION
            'Receiving staff member does not belong to this hospital';

    END IF;


    -- Lock and validate medicine.

    SELECT is_active
    INTO v_medicine_active
    FROM public.pharmacy_medicines
    WHERE id = p_medicine_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;


    IF NOT FOUND OR v_medicine_active IS NOT TRUE THEN

        RAISE EXCEPTION
            'Medicine does not exist or is inactive in this hospital';

    END IF;


    -- Validate supplier when provided.

    IF p_supplier_id IS NOT NULL THEN

        SELECT is_active
        INTO v_supplier_active
        FROM public.pharmacy_suppliers
        WHERE id = p_supplier_id
          AND hospital_id = p_hospital_id;

        IF NOT FOUND OR v_supplier_active IS NOT TRUE THEN

            RAISE EXCEPTION
                'Supplier does not exist or is inactive in this hospital';

        END IF;

    END IF;


    -- Create stock batch.

    INSERT INTO public.pharmacy_stock_batches (
        hospital_id,
        medicine_id,
        supplier_id,
        batch_number,
        quantity_received,
        quantity_available,
        unit_cost,
        selling_price,
        expiry_date,
        received_by,
        notes
    )

    VALUES (
        p_hospital_id,
        p_medicine_id,
        p_supplier_id,
        TRIM(p_batch_number),
        p_quantity,
        p_quantity,
        p_unit_cost,
        p_selling_price,
        p_expiry_date,
        p_received_by,
        p_notes
    )

    RETURNING id INTO v_batch_id;


    -- Record stock movement.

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
        p_received_by
    );


    RETURN v_batch_id;

END;
$$;


-- ============================================================
-- 6. DISPENSE PHARMACY STOCK
--
-- Six-argument compatibility function.
--
-- The seven-argument overload and the full atomic dispensing
-- function from migration 013 are preserved.
--
-- ============================================================

CREATE OR REPLACE FUNCTION public.dispense_pharmacy_stock(
    p_hospital_id UUID,
    p_batch_id UUID,
    p_prescription_item_id UUID,
    p_quantity NUMERIC,
    p_performed_by UUID,
    p_notes TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$

DECLARE
    v_prescription_id UUID;
    v_patient_id UUID;
    v_prescription_hospital_id UUID;
    v_prescription_status TEXT;

    v_item_medicine_id UUID;
    v_prescribed_quantity NUMERIC;

    v_previously_dispensed NUMERIC;

    v_medicine_id UUID;
    v_available_quantity NUMERIC;
    v_expiry_date DATE;

    v_dispense_id UUID;
    v_all_items_dispensed BOOLEAN;

BEGIN

    -- --------------------------------------------------------
    -- Validate input
    -- --------------------------------------------------------

    IF p_hospital_id IS NULL
       OR p_batch_id IS NULL
       OR p_prescription_item_id IS NULL THEN

        RAISE EXCEPTION
            'Hospital, batch and prescription item are required';

    END IF;


    IF p_quantity IS NULL OR p_quantity <= 0 THEN

        RAISE EXCEPTION
            'Dispensing quantity must be greater than zero';

    END IF;


    IF p_performed_by IS NULL
       OR NOT EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            WHERE hm.id = p_performed_by
              AND hm.hospital_id = p_hospital_id
       ) THEN

        RAISE EXCEPTION
            'Dispensing staff member does not belong to this hospital';

    END IF;


    -- --------------------------------------------------------
    -- Lock prescription and prescription item
    -- --------------------------------------------------------

    SELECT
        p.id,
        p.patient_id,
        p.hospital_id,
        p.prescription_status,
        pi.medicine_id,
        pi.quantity

    INTO
        v_prescription_id,
        v_patient_id,
        v_prescription_hospital_id,
        v_prescription_status,
        v_item_medicine_id,
        v_prescribed_quantity

    FROM public.prescription_items pi

    JOIN public.prescriptions p
        ON p.id = pi.prescription_id

    WHERE pi.id = p_prescription_item_id

    FOR UPDATE OF p, pi;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Prescription item was not found';

    END IF;


    IF v_prescription_hospital_id <> p_hospital_id THEN

        RAISE EXCEPTION
            'Prescription belongs to another hospital';

    END IF;


    IF v_prescription_status <> 'issued' THEN

        RAISE EXCEPTION
            'Only issued prescriptions can be dispensed';

    END IF;


    IF v_item_medicine_id IS NULL THEN

        RAISE EXCEPTION
            'Prescription item is not linked to a catalogue medicine';

    END IF;


    IF v_prescribed_quantity IS NULL
       OR v_prescribed_quantity <= 0 THEN

        RAISE EXCEPTION
            'Prescription item has an invalid prescribed quantity';

    END IF;


    -- --------------------------------------------------------
    -- Lock and validate stock batch
    -- --------------------------------------------------------

    SELECT
        medicine_id,
        quantity_available,
        expiry_date

    INTO
        v_medicine_id,
        v_available_quantity,
        v_expiry_date

    FROM public.pharmacy_stock_batches

    WHERE id = p_batch_id
      AND hospital_id = p_hospital_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Stock batch was not found in this hospital';

    END IF;


    IF v_medicine_id <> v_item_medicine_id THEN

        RAISE EXCEPTION
            'Selected batch does not match the prescribed medicine';

    END IF;


    IF v_expiry_date IS NOT NULL
       AND v_expiry_date < CURRENT_DATE THEN

        RAISE EXCEPTION
            'Expired stock cannot be dispensed';

    END IF;


    IF v_available_quantity < p_quantity THEN

        RAISE EXCEPTION
            'Insufficient stock in selected batch';

    END IF;


    -- --------------------------------------------------------
    -- Check previous dispensing records.
    --
    -- pharmacy_dispenses is the source of truth for the
    -- quantity already dispensed against this item.
    -- --------------------------------------------------------

    SELECT COALESCE(
        SUM(pd.quantity_dispensed),
        0
    )

    INTO v_previously_dispensed

    FROM public.pharmacy_dispenses pd

    WHERE pd.prescription_item_id = p_prescription_item_id
      AND pd.hospital_id = p_hospital_id;


    IF v_previously_dispensed + p_quantity > v_prescribed_quantity THEN

        RAISE EXCEPTION
            'Dispensing quantity exceeds the prescribed quantity';

    END IF;


    -- --------------------------------------------------------
    -- Deduct stock
    -- --------------------------------------------------------

    UPDATE public.pharmacy_stock_batches

    SET quantity_available = quantity_available - p_quantity

    WHERE id = p_batch_id
      AND hospital_id = p_hospital_id
      AND quantity_available >= p_quantity;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Stock changed during dispensing. Please retry';

    END IF;


    -- --------------------------------------------------------
    -- Record pharmacy dispensing
    -- --------------------------------------------------------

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
        v_prescription_id,
        p_prescription_item_id,
        v_patient_id,
        v_medicine_id,
        p_batch_id,
        p_quantity,
        p_performed_by,
        p_notes
    )

    RETURNING id INTO v_dispense_id;


    -- --------------------------------------------------------
    -- Record stock movement
    -- --------------------------------------------------------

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
        v_medicine_id,
        p_batch_id,
        'dispensed',
        p_quantity,
        'prescription_item',
        p_prescription_item_id,
        p_notes,
        p_performed_by
    );


    -- --------------------------------------------------------
    -- Determine whether every prescription item is fulfilled.
    -- --------------------------------------------------------

    SELECT NOT EXISTS (

        SELECT 1

        FROM public.prescription_items pi

        WHERE pi.prescription_id = v_prescription_id

          AND COALESCE(
              (
                  SELECT SUM(pd.quantity_dispensed)

                  FROM public.pharmacy_dispenses pd

                  WHERE pd.prescription_item_id = pi.id
                    AND pd.hospital_id = p_hospital_id
              ),
              0
          ) < pi.quantity

    )

    INTO v_all_items_dispensed;


    -- --------------------------------------------------------
    -- Update prescription only when all items are fulfilled.
    --
    -- The existing sync_dispensed_prescription trigger
    -- creates patient_medications records.
    --
    -- Do not insert patient_medications manually here.
    -- --------------------------------------------------------

    IF v_all_items_dispensed THEN

        UPDATE public.prescriptions

        SET
            dispensing_status = 'dispensed',
            dispensed_at = COALESCE(dispensed_at, NOW()),
            dispensed_by = p_performed_by,
            updated_at = NOW()

        WHERE id = v_prescription_id
          AND hospital_id = p_hospital_id
          AND prescription_status = 'issued'
          AND dispensing_status = 'pending';

    END IF;


    RETURN v_dispense_id;

END;
$$;


-- ============================================================
-- 7. ADJUST PHARMACY STOCK
-- ============================================================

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
SET search_path = public, pg_temp
AS $$

DECLARE
    v_medicine_id UUID;
    v_available_quantity NUMERIC;

    v_movement_id UUID;
    v_movement_type TEXT;

BEGIN

    -- Validate quantity.

    IF p_quantity IS NULL OR p_quantity <= 0 THEN

        RAISE EXCEPTION
            'Adjustment quantity must be greater than zero';

    END IF;


    -- Validate adjustment direction.

    IF p_direction NOT IN ('in', 'out') THEN

        RAISE EXCEPTION
            'Adjustment direction must be in or out';

    END IF;


    -- Validate reason.

    IF p_reason IS NULL
       OR TRIM(p_reason) = '' THEN

        RAISE EXCEPTION
            'Adjustment reason is required';

    END IF;


    -- Validate staff membership.

    IF p_performed_by IS NULL
       OR NOT EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            WHERE hm.id = p_performed_by
              AND hm.hospital_id = p_hospital_id
       ) THEN

        RAISE EXCEPTION
            'Adjusting staff member does not belong to this hospital';

    END IF;


    -- Lock batch.

    SELECT
        medicine_id,
        quantity_available

    INTO
        v_medicine_id,
        v_available_quantity

    FROM public.pharmacy_stock_batches

    WHERE id = p_batch_id
      AND hospital_id = p_hospital_id

    FOR UPDATE;


    IF NOT FOUND THEN

        RAISE EXCEPTION
            'Stock batch was not found in this hospital';

    END IF;


    -- Prevent negative inventory.

    IF p_direction = 'out'
       AND v_available_quantity < p_quantity THEN

        RAISE EXCEPTION
            'Adjustment exceeds available stock';

    END IF;


    -- Increase stock.

    IF p_direction = 'in' THEN

        UPDATE public.pharmacy_stock_batches

        SET
            quantity_available = quantity_available + p_quantity,
            quantity_received = quantity_received + p_quantity

        WHERE id = p_batch_id
          AND hospital_id = p_hospital_id;

        v_movement_type := 'adjustment_in';


    -- Decrease stock.

    ELSE

        UPDATE public.pharmacy_stock_batches

        SET
            quantity_available = quantity_available - p_quantity

        WHERE id = p_batch_id
          AND hospital_id = p_hospital_id;

        v_movement_type := 'adjustment_out';

    END IF;


    -- Record adjustment.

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
        v_medicine_id,
        p_batch_id,
        v_movement_type,
        p_quantity,
        'stock_adjustment',
        p_batch_id,
        p_reason,
        p_performed_by
    )

    RETURNING id INTO v_movement_id;


    RETURN v_movement_id;

END;
$$;


-- ============================================================
-- 8. FUNCTION EXECUTION PERMISSIONS
-- ============================================================

REVOKE ALL ON FUNCTION public.receive_pharmacy_stock(
    UUID,
    UUID,
    UUID,
    TEXT,
    NUMERIC,
    NUMERIC,
    NUMERIC,
    DATE,
    UUID,
    TEXT
)
FROM PUBLIC, anon, authenticated;


REVOKE ALL ON FUNCTION public.dispense_pharmacy_stock(
    UUID,
    UUID,
    UUID,
    NUMERIC,
    UUID,
    TEXT
)
FROM PUBLIC, anon, authenticated;


REVOKE ALL ON FUNCTION public.adjust_pharmacy_stock(
    UUID,
    UUID,
    NUMERIC,
    TEXT,
    TEXT,
    UUID
)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION public.receive_pharmacy_stock(
    UUID,
    UUID,
    UUID,
    TEXT,
    NUMERIC,
    NUMERIC,
    NUMERIC,
    DATE,
    UUID,
    TEXT
)
TO service_role;


GRANT EXECUTE ON FUNCTION public.dispense_pharmacy_stock(
    UUID,
    UUID,
    UUID,
    NUMERIC,
    UUID,
    TEXT
)
TO service_role;


GRANT EXECUTE ON FUNCTION public.adjust_pharmacy_stock(
    UUID,
    UUID,
    NUMERIC,
    TEXT,
    TEXT,
    UUID
)
TO service_role;


-- ============================================================
-- END OF 007_pharmacy_management.sql
-- ============================================================
