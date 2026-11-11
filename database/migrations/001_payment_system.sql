
BEGIN;

-- =========================================================
-- 001: AFYA SMART PAYMENT SYSTEM
-- Creates payment, transaction and refund structures.
-- Does not settle invoices or change existing payment records.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    patient_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    service_type TEXT NOT NULL,
    service_reference_id UUID,
    amount NUMERIC(12, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'KES',
    payment_method TEXT NOT NULL,
    payment_environment TEXT NOT NULL DEFAULT 'sandbox',
    payment_status TEXT NOT NULL DEFAULT 'pending',
    idempotency_key TEXT,
    description TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payments_amount_positive CHECK (amount > 0),
    CONSTRAINT payments_currency_check CHECK (currency = 'KES'),

    CONSTRAINT payments_method_check CHECK (
        payment_method IN ('mpesa', 'cash', 'bank_transfer', 'card')
    ),

    CONSTRAINT payments_environment_check CHECK (
        payment_environment IN ('sandbox', 'production')
    ),

    CONSTRAINT payments_status_check CHECK (
        payment_status IN (
            'pending',
            'processing',
            'paid',
            'failed',
            'cancelled',
            'partially_refunded',
            'refunded',
            'reversed',
            'expired'
        )
    ),

    CONSTRAINT payments_service_type_check CHECK (
        service_type IN (
            'appointment',
            'consultation',
            'laboratory',
            'prescription',
            'pharmacy',
            'other'
        )
    ),

    CONSTRAINT payments_metadata_object CHECK (
        jsonb_typeof(metadata) = 'object'
    )
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id UUID NOT NULL
        REFERENCES public.payments(id) ON DELETE RESTRICT,

    provider TEXT NOT NULL DEFAULT 'daraja',
    payment_environment TEXT NOT NULL DEFAULT 'sandbox',
    transaction_status TEXT NOT NULL DEFAULT 'initiated',

    merchant_request_id TEXT,
    checkout_request_id TEXT,
    mpesa_receipt_number TEXT,
    phone_number TEXT,

    amount NUMERIC(12, 2) NOT NULL,

    result_code TEXT,
    result_description TEXT,

    request_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    response_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    callback_payload JSONB NOT NULL DEFAULT '{}'::jsonb,

    callback_received_at TIMESTAMPTZ,
    processed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payment_transactions_amount_positive
        CHECK (amount > 0),

    CONSTRAINT payment_transactions_provider_check
        CHECK (provider IN ('daraja', 'bank', 'card', 'manual')),

    CONSTRAINT payment_transactions_environment_check
        CHECK (payment_environment IN ('sandbox', 'production')),

    CONSTRAINT payment_transactions_status_check
        CHECK (
            transaction_status IN (
                'initiated',
                'pending',
                'successful',
                'failed',
                'cancelled',
                'reversed',
                'unknown'
            )
        ),

    CONSTRAINT payment_transactions_request_object
        CHECK (jsonb_typeof(request_payload) = 'object'),

    CONSTRAINT payment_transactions_response_object
        CHECK (jsonb_typeof(response_payload) = 'object'),

    CONSTRAINT payment_transactions_callback_object
        CHECK (jsonb_typeof(callback_payload) = 'object')
);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    payment_id UUID NOT NULL
        REFERENCES public.payments(id) ON DELETE RESTRICT,

    amount NUMERIC(12, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'KES',
    refund_status TEXT NOT NULL DEFAULT 'requested',

    reason TEXT,
    provider_reference TEXT,

    requested_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    processed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,

    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payment_refunds_amount_positive
        CHECK (amount > 0),

    CONSTRAINT payment_refunds_currency_check
        CHECK (currency = 'KES'),

    CONSTRAINT payment_refunds_status_check
        CHECK (
            refund_status IN (
                'requested',
                'processing',
                'completed',
                'failed',
                'rejected'
            )
        ),

    CONSTRAINT payment_refunds_metadata_object
        CHECK (jsonb_typeof(metadata) = 'object')
);

-- =========================================================
-- INDEXES
-- =========================================================

CREATE UNIQUE INDEX IF NOT EXISTS payments_hospital_idempotency_unique
ON public.payments (hospital_id, idempotency_key)
WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS payments_hospital_created_idx
ON public.payments (hospital_id, created_at DESC);

CREATE INDEX IF NOT EXISTS payments_patient_created_idx
ON public.payments (patient_profile_id, created_at DESC);

CREATE INDEX IF NOT EXISTS payments_status_idx
ON public.payments (hospital_id, payment_status);

CREATE INDEX IF NOT EXISTS payments_service_reference_idx
ON public.payments (hospital_id, service_type, service_reference_id);

CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_checkout_unique
ON public.payment_transactions (
    provider,
    payment_environment,
    checkout_request_id
)
WHERE checkout_request_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_receipt_unique
ON public.payment_transactions (
    provider,
    payment_environment,
    mpesa_receipt_number
)
WHERE mpesa_receipt_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS payment_transactions_payment_idx
ON public.payment_transactions (payment_id, created_at DESC);

CREATE INDEX IF NOT EXISTS payment_transactions_merchant_request_idx
ON public.payment_transactions (merchant_request_id)
WHERE merchant_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS payment_refunds_payment_idx
ON public.payment_refunds (payment_id, created_at DESC);

CREATE INDEX IF NOT EXISTS payment_refunds_status_idx
ON public.payment_refunds (refund_status, created_at DESC);

-- =========================================================
-- ROW LEVEL SECURITY
-- Direct client access remains restricted.
-- The trusted backend uses the service_role connection.
-- =========================================================

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;

COMMIT;
