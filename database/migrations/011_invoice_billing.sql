
BEGIN;

CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id),
    patient_id UUID NOT NULL REFERENCES public.patients(id),
    invoice_number TEXT NOT NULL,
    invoice_status TEXT NOT NULL DEFAULT 'draft',
    currency TEXT NOT NULL DEFAULT 'KES',
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
    amount_paid NUMERIC(12,2) NOT NULL DEFAULT 0,
    balance_due NUMERIC(12,2) NOT NULL DEFAULT 0,
    description TEXT,
    issued_at TIMESTAMPTZ,
    due_at TIMESTAMPTZ,
    created_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT invoices_status_check
        CHECK (
            invoice_status IN (
                'draft',
                'issued',
                'partially_paid',
                'paid',
                'cancelled',
                'overdue'
            )
        ),

    CONSTRAINT invoices_currency_check
        CHECK (currency = 'KES'),

    CONSTRAINT invoices_amounts_check
        CHECK (
            subtotal >= 0
            AND tax_amount >= 0
            AND total_amount >= 0
            AND amount_paid >= 0
            AND balance_due >= 0
            AND amount_paid <= total_amount
        ),

    CONSTRAINT invoices_hospital_id_unique
        UNIQUE (hospital_id, id),

    CONSTRAINT invoices_number_unique
        UNIQUE (hospital_id, invoice_number)
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL,
    invoice_id UUID NOT NULL,
    service_type TEXT NOT NULL,
    service_reference_id UUID,
    description TEXT NOT NULL,
    quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
    unit_price NUMERIC(12,2) NOT NULL,
    line_total NUMERIC(12,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT invoice_items_invoice_fk
        FOREIGN KEY (hospital_id, invoice_id)
        REFERENCES public.invoices(hospital_id, id)
        ON DELETE CASCADE,

    CONSTRAINT invoice_items_service_type_check
        CHECK (
            service_type IN (
                'appointment',
                'consultation',
                'laboratory',
                'prescription',
                'pharmacy',
                'other'
            )
        ),

    CONSTRAINT invoice_items_quantity_check
        CHECK (quantity > 0),

    CONSTRAINT invoice_items_price_check
        CHECK (unit_price >= 0 AND line_total >= 0)
);

-- Link payment records to invoices without deleting existing payment data.
ALTER TABLE public.payments
    ADD COLUMN IF NOT EXISTS invoice_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'payments_invoice_hospital_fk'
          AND conrelid = 'public.payments'::regclass
    ) THEN
        ALTER TABLE public.payments
            ADD CONSTRAINT payments_invoice_hospital_fk
            FOREIGN KEY (hospital_id, invoice_id)
            REFERENCES public.invoices(hospital_id, id);
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS invoices_hospital_created_idx
    ON public.invoices(hospital_id, created_at DESC);

CREATE INDEX IF NOT EXISTS invoices_patient_created_idx
    ON public.invoices(patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS invoices_status_idx
    ON public.invoices(hospital_id, invoice_status);

CREATE INDEX IF NOT EXISTS invoice_items_invoice_idx
    ON public.invoice_items(invoice_id);

CREATE INDEX IF NOT EXISTS invoice_items_service_idx
    ON public.invoice_items(service_type, service_reference_id);

CREATE INDEX IF NOT EXISTS payments_invoice_idx
    ON public.payments(hospital_id, invoice_id)
    WHERE invoice_id IS NOT NULL;

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS invoices_patient_select
    ON public.invoices;

CREATE POLICY invoices_patient_select
    ON public.invoices
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.patients p
            WHERE p.id = invoices.patient_id
              AND p.profile_id = (SELECT auth.uid())
              AND p.hospital_id = invoices.hospital_id
        )
    );

DROP POLICY IF EXISTS invoices_staff_select
    ON public.invoices;

CREATE POLICY invoices_staff_select
    ON public.invoices
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            JOIN public.role_permissions rp
                ON rp.role_id = hm.role_id
            JOIN public.permissions p
                ON p.id = rp.permission_id
            WHERE hm.hospital_id = invoices.hospital_id
              AND hm.user_id = (SELECT auth.uid())
              AND hm.membership_status = 'active'
              AND p.code = 'payments.view'
        )
    );

DROP POLICY IF EXISTS invoice_items_patient_select
    ON public.invoice_items;

CREATE POLICY invoice_items_patient_select
    ON public.invoice_items
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.invoices i
            JOIN public.patients p
                ON p.id = i.patient_id
            WHERE i.id = invoice_items.invoice_id
              AND i.hospital_id = invoice_items.hospital_id
              AND p.hospital_id = i.hospital_id
              AND p.profile_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS invoice_items_staff_select
    ON public.invoice_items;

CREATE POLICY invoice_items_staff_select
    ON public.invoice_items
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            JOIN public.role_permissions rp
                ON rp.role_id = hm.role_id
            JOIN public.permissions p
                ON p.id = rp.permission_id
            WHERE hm.hospital_id = invoice_items.hospital_id
              AND hm.user_id = (SELECT auth.uid())
              AND hm.membership_status = 'active'
              AND p.code = 'payments.view'
        )
    );

GRANT SELECT ON public.invoices TO authenticated;
GRANT SELECT ON public.invoice_items TO authenticated;

COMMIT;
