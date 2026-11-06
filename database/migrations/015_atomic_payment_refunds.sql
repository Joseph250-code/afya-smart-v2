BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_external_reference_unique
ON public.payment_transactions (
    provider,
    payment_environment,
    (response_payload ->> 'provider_reference')
)
WHERE provider IN ('bank_transfer', 'card')
AND response_payload ? 'provider_reference'
AND NULLIF(response_payload ->> 'provider_reference', '') IS NOT NULL;

CREATE OR REPLACE FUNCTION public.process_payment_refund_atomic(
    p_hospital_id UUID,
    p_refund_id UUID,
    p_user_id UUID,
    p_decision TEXT,
    p_provider_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_refund public.payment_refunds%ROWTYPE;
    v_payment public.payments%ROWTYPE;
    v_invoice public.invoices%ROWTYPE;
    v_completed_refunds NUMERIC(12, 2);
    v_new_amount_paid NUMERIC(12, 2);
    v_new_balance_due NUMERIC(12, 2);
    v_new_invoice_status TEXT;
    v_new_payment_status TEXT;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    IF p_decision NOT IN ('processing', 'completed', 'rejected', 'failed') THEN
        RAISE EXCEPTION 'Invalid refund decision';
    END IF;

    SELECT r.*
    INTO v_refund
    FROM public.payment_refunds r
    WHERE r.id = p_refund_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Refund request not found';
    END IF;

    SELECT p.*
    INTO v_payment
    FROM public.payments p
    WHERE p.id = v_refund.payment_id
      AND p.hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment not found';
    END IF;

    IF v_refund.refund_status NOT IN ('requested', 'processing') THEN
        RAISE EXCEPTION 'Refund has already been processed';
    END IF;

    IF p_decision = 'completed' THEN
        IF p_provider_reference IS NULL
           OR LENGTH(TRIM(p_provider_reference)) = 0 THEN
            RAISE EXCEPTION 'Verified refund provider reference is required';
        END IF;

        IF v_payment.payment_status NOT IN ('paid', 'partially_refunded') THEN
            RAISE EXCEPTION 'Payment is not eligible for refund settlement';
        END IF;

        SELECT COALESCE(SUM(r.amount), 0)
        INTO v_completed_refunds
        FROM public.payment_refunds r
        WHERE r.payment_id = v_payment.id
          AND r.refund_status = 'completed'
          AND r.id <> v_refund.id;

        IF v_completed_refunds + v_refund.amount > v_payment.amount THEN
            RAISE EXCEPTION 'Total refunds exceed the payment amount';
        END IF;

        IF v_payment.invoice_id IS NOT NULL THEN
            SELECT i.*
            INTO v_invoice
            FROM public.invoices i
            WHERE i.id = v_payment.invoice_id
              AND i.hospital_id = p_hospital_id
            FOR UPDATE;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'Linked invoice was not found';
            END IF;

            IF v_invoice.amount_paid < v_refund.amount THEN
                RAISE EXCEPTION 'Refund exceeds the invoice paid balance';
            END IF;

            v_new_amount_paid := v_invoice.amount_paid - v_refund.amount;
            v_new_balance_due := v_invoice.total_amount - v_new_amount_paid;

            IF v_new_amount_paid <= 0 THEN
                v_new_invoice_status := 'issued';
            ELSIF v_new_balance_due <= 0 THEN
                v_new_invoice_status := 'paid';
            ELSE
                v_new_invoice_status := 'partially_paid';
            END IF;

            UPDATE public.invoices
            SET
                amount_paid = v_new_amount_paid,
                balance_due = v_new_balance_due,
                invoice_status = v_new_invoice_status,
                updated_at = v_now
            WHERE id = v_invoice.id
              AND hospital_id = p_hospital_id;
        END IF;

        v_completed_refunds := v_completed_refunds + v_refund.amount;

        IF v_completed_refunds >= v_payment.amount THEN
            v_new_payment_status := 'refunded';
        ELSE
            v_new_payment_status := 'partially_refunded';
        END IF;

        UPDATE public.payments
        SET
            payment_status = v_new_payment_status,
            updated_at = v_now
        WHERE id = v_payment.id
          AND hospital_id = p_hospital_id;
    END IF;

    UPDATE public.payment_refunds
    SET
        refund_status = p_decision,
        provider_reference = CASE
            WHEN p_provider_reference IS NOT NULL
            THEN TRIM(p_provider_reference)
            ELSE provider_reference
        END,
        processed_by = p_user_id,
        processed_at = CASE
            WHEN p_decision IN ('completed', 'rejected', 'failed')
            THEN v_now
            ELSE NULL
        END,
        updated_at = v_now
    WHERE id = v_refund.id
    RETURNING * INTO v_refund;

    RETURN jsonb_build_object(
        'success', TRUE,
        'refund_id', v_refund.id,
        'refund_status', v_refund.refund_status,
        'payment_id', v_payment.id,
        'payment_status', CASE
            WHEN p_decision = 'completed'
            THEN v_new_payment_status
            ELSE v_payment.payment_status
        END,
        'invoice_id', v_payment.invoice_id,
        'invoice_status', CASE
            WHEN p_decision = 'completed'
                 AND v_payment.invoice_id IS NOT NULL
            THEN v_new_invoice_status
            ELSE NULL
        END
    );
END;
$$;

REVOKE ALL ON FUNCTION public.process_payment_refund_atomic(
    UUID, UUID, UUID, TEXT, TEXT
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.process_payment_refund_atomic(
    UUID, UUID, UUID, TEXT, TEXT
) FROM anon, authenticated;

GRANT EXECUTE ON FUNCTION public.process_payment_refund_atomic(
    UUID, UUID, UUID, TEXT, TEXT
) TO service_role;

COMMIT;
