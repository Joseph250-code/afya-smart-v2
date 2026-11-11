
-- ============================================================
-- 012_invoice_settlement.sql
-- Afya Smart V2
-- Atomic invoice payment settlement
-- ============================================================

-- ------------------------------------------------------------
-- 1. Enforce hospital ownership of invoice payments
-- ------------------------------------------------------------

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
            REFERENCES public.invoices (hospital_id, id)
            ON DELETE RESTRICT;
    END IF;
END;
$$;

-- ------------------------------------------------------------
-- 2. Atomic invoice settlement
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.settle_invoice_payment(
    p_payment_id UUID,
    p_hospital_id UUID,
    p_provider_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_payment public.payments%ROWTYPE;
    v_invoice public.invoices%ROWTYPE;

    v_patient_profile_id UUID;

    v_new_amount_paid NUMERIC(12,2);
    v_new_balance NUMERIC(12,2);
    v_new_status TEXT;

    v_now TIMESTAMPTZ := NOW();
BEGIN
    -- --------------------------------------------------------
    -- Validate request identifiers
    -- --------------------------------------------------------

    IF p_payment_id IS NULL OR p_hospital_id IS NULL THEN
        RAISE EXCEPTION
            'Payment ID and hospital ID are required';
    END IF;

    -- --------------------------------------------------------
    -- Lock payment row
    -- --------------------------------------------------------

    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE id = p_payment_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Payment not found for this hospital';
    END IF;

    -- --------------------------------------------------------
    -- Idempotency protection
    -- --------------------------------------------------------

    IF v_payment.payment_status = 'paid' THEN
        RETURN jsonb_build_object(
            'success', TRUE,
            'already_settled', TRUE,
            'payment_id', v_payment.id,
            'invoice_id', v_payment.invoice_id,
            'payment_status', 'paid'
        );
    END IF;

    -- Only verified payments in pending or processing state
    -- may be settled through this function.
    IF v_payment.payment_status NOT IN ('pending', 'processing') THEN
        RAISE EXCEPTION
            'Payment cannot be settled from status %',
            v_payment.payment_status;
    END IF;

    IF v_payment.invoice_id IS NULL THEN
        RAISE EXCEPTION
            'Payment is not linked to an invoice';
    END IF;

    IF v_payment.amount IS NULL OR v_payment.amount <= 0 THEN
        RAISE EXCEPTION
            'Payment amount must be positive';
    END IF;

    -- --------------------------------------------------------
    -- Lock invoice row
    -- --------------------------------------------------------

    SELECT *
    INTO v_invoice
    FROM public.invoices
    WHERE id = v_payment.invoice_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Invoice not found for this hospital';
    END IF;

    -- --------------------------------------------------------
    -- Validate invoice patient ownership
    -- --------------------------------------------------------

    SELECT profile_id
    INTO v_patient_profile_id
    FROM public.patients
    WHERE id = v_invoice.patient_id
      AND hospital_id = p_hospital_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Invoice patient was not found';
    END IF;

    IF v_patient_profile_id IS DISTINCT FROM
       v_payment.patient_profile_id THEN
        RAISE EXCEPTION
            'Payment patient does not match invoice patient';
    END IF;

    -- --------------------------------------------------------
    -- Validate invoice financial consistency
    -- --------------------------------------------------------

    IF v_invoice.total_amount IS NULL
       OR v_invoice.amount_paid IS NULL
       OR v_invoice.balance_due IS NULL THEN
        RAISE EXCEPTION
            'Invoice contains missing financial values';
    END IF;

    IF v_invoice.total_amount < 0
       OR v_invoice.amount_paid < 0
       OR v_invoice.balance_due < 0 THEN
        RAISE EXCEPTION
            'Invoice contains invalid negative financial values';
    END IF;

    IF v_invoice.amount_paid > v_invoice.total_amount THEN
        RAISE EXCEPTION
            'Invoice amount paid exceeds invoice total';
    END IF;

    IF v_invoice.balance_due <>
       (v_invoice.total_amount - v_invoice.amount_paid) THEN
        RAISE EXCEPTION
            'Invoice balance is inconsistent. Expected balance_due to equal total_amount minus amount_paid';
    END IF;

    IF v_invoice.invoice_status NOT IN ('issued', 'partially_paid') THEN
        RAISE EXCEPTION
            'Invoice cannot accept payments in status %',
            v_invoice.invoice_status;
    END IF;

    IF v_invoice.balance_due <= 0 THEN
        RAISE EXCEPTION
            'Invoice has no outstanding balance';
    END IF;

    -- --------------------------------------------------------
    -- Validate payment amount against current outstanding
    -- balance while the invoice is locked.
    -- --------------------------------------------------------

    IF v_payment.amount > v_invoice.balance_due THEN
        RAISE EXCEPTION
            'Payment exceeds the outstanding invoice balance';
    END IF;

    -- --------------------------------------------------------
    -- Calculate new invoice values
    -- --------------------------------------------------------

    v_new_amount_paid :=
        ROUND(
            COALESCE(v_invoice.amount_paid, 0) + v_payment.amount,
            2
        );

    v_new_balance :=
        ROUND(
            v_invoice.total_amount - v_new_amount_paid,
            2
        );

    IF v_new_balance < 0 THEN
        RAISE EXCEPTION
            'Payment would exceed the invoice total';
    END IF;

    IF v_new_balance = 0 THEN
        v_new_status := 'paid';
    ELSE
        v_new_status := 'partially_paid';
    END IF;

    -- --------------------------------------------------------
    -- Update invoice
    --
    -- This occurs only after the payment has been verified
    -- by the trusted backend payment workflow.
    -- --------------------------------------------------------

    UPDATE public.invoices
    SET
        amount_paid = v_new_amount_paid,
        balance_due = v_new_balance,
        invoice_status = v_new_status,
        updated_at = v_now
    WHERE id = v_invoice.id
      AND hospital_id = p_hospital_id;

    -- --------------------------------------------------------
    -- Mark payment as paid
    -- --------------------------------------------------------

    UPDATE public.payments
    SET
        payment_status = 'paid',
        paid_at = COALESCE(paid_at, v_now),
        metadata = COALESCE(metadata, '{}'::jsonb)
            || jsonb_build_object(
                'settled_at', v_now,
                'settlement_reference', p_provider_reference
            ),
        updated_at = v_now
    WHERE id = v_payment.id
      AND hospital_id = p_hospital_id;

    -- --------------------------------------------------------
    -- Update appointment payment status when applicable
    -- --------------------------------------------------------

    IF v_payment.service_type = 'appointment'
       AND v_payment.service_reference_id IS NOT NULL THEN

        UPDATE public.appointments
        SET
            payment_status = 'paid',
            updated_at = v_now
        WHERE id = v_payment.service_reference_id
          AND hospital_id = p_hospital_id;
    END IF;

    -- --------------------------------------------------------
    -- Return settlement result
    -- --------------------------------------------------------

    RETURN jsonb_build_object(
        'success', TRUE,
        'already_settled', FALSE,
        'payment_id', v_payment.id,
        'invoice_id', v_invoice.id,
        'payment_amount', v_payment.amount,
        'invoice_total', v_invoice.total_amount,
        'previous_amount_paid', v_invoice.amount_paid,
        'invoice_amount_paid', v_new_amount_paid,
        'previous_balance_due', v_invoice.balance_due,
        'invoice_balance_due', v_new_balance,
        'invoice_status', v_new_status,
        'payment_status', 'paid',
        'settled_at', v_now,
        'settlement_reference', p_provider_reference
    );
END;
$$;

-- ------------------------------------------------------------
-- 3. Restrict execution
-- ------------------------------------------------------------

REVOKE ALL ON FUNCTION public.settle_invoice_payment(
    UUID, UUID, TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.settle_invoice_payment(
    UUID, UUID, TEXT
)
TO service_role;

-- ============================================================
-- END 012_invoice_settlement.sql
-- ============================================================
