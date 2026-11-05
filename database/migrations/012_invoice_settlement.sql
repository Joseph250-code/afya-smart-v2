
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


CREATE OR REPLACE FUNCTION public.settle_invoice_payment(
    p_payment_id uuid,
    p_hospital_id uuid,
    p_provider_reference text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_payment public.payments%ROWTYPE;
    v_invoice public.invoices%ROWTYPE;
    v_patient_profile_id uuid;
    v_new_amount_paid numeric(12,2);
    v_new_balance numeric(12,2);
    v_new_status text;
    v_now timestamptz := now();
BEGIN
    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE id = p_payment_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment not found for this hospital';
    END IF;

    IF v_payment.payment_status = 'paid' THEN
        RETURN jsonb_build_object(
            'success', true,
            'already_settled', true,
            'payment_id', v_payment.id,
            'invoice_id', v_payment.invoice_id,
            'payment_status', 'paid'
        );
    END IF;

    IF v_payment.payment_status NOT IN ('pending', 'processing') THEN
        RAISE EXCEPTION 'Payment cannot be settled from status %',
            v_payment.payment_status;
    END IF;

    IF v_payment.invoice_id IS NULL THEN
        RAISE EXCEPTION 'Payment is not linked to an invoice';
    END IF;

    SELECT *
    INTO v_invoice
    FROM public.invoices
    WHERE id = v_payment.invoice_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found for this hospital';
    END IF;

    SELECT profile_id
    INTO v_patient_profile_id
    FROM public.patients
    WHERE id = v_invoice.patient_id
      AND hospital_id = p_hospital_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice patient was not found';
    END IF;

    IF v_patient_profile_id <> v_payment.patient_profile_id THEN
        RAISE EXCEPTION 'Payment patient does not match invoice patient';
    END IF;

    IF v_invoice.invoice_status NOT IN ('issued', 'partially_paid') THEN
        RAISE EXCEPTION 'Invoice cannot accept payments in status %',
            v_invoice.invoice_status;
    END IF;

    IF v_payment.amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be positive';
    END IF;

    IF v_payment.amount > v_invoice.balance_due THEN
        RAISE EXCEPTION 'Payment exceeds the outstanding invoice balance';
    END IF;

    v_new_amount_paid :=
        COALESCE(v_invoice.amount_paid, 0) + v_payment.amount;

    v_new_balance :=
        COALESCE(v_invoice.total_amount, 0) - v_new_amount_paid;

    IF v_new_balance < 0 THEN
        RAISE EXCEPTION 'Payment would exceed the invoice total';
    END IF;

    IF v_new_balance = 0 THEN
        v_new_status := 'paid';
    ELSE
        v_new_status := 'partially_paid';
    END IF;

    UPDATE public.invoices
    SET
        amount_paid = v_new_amount_paid,
        balance_due = v_new_balance,
        invoice_status = v_new_status,
        updated_at = v_now
    WHERE id = v_invoice.id
      AND hospital_id = p_hospital_id;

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

    IF v_payment.service_type = 'appointment'
       AND v_payment.service_reference_id IS NOT NULL THEN

        UPDATE public.appointments
        SET
            payment_status = 'paid',
            updated_at = v_now
        WHERE id = v_payment.service_reference_id
          AND hospital_id = p_hospital_id;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'already_settled', false,
        'payment_id', v_payment.id,
        'invoice_id', v_invoice.id,
        'payment_amount', v_payment.amount,
        'invoice_amount_paid', v_new_amount_paid,
        'invoice_balance_due', v_new_balance,
        'invoice_status', v_new_status,
        'payment_status', 'paid'
    );
END;
$$;


REVOKE ALL ON FUNCTION public.settle_invoice_payment(uuid, uuid, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.settle_invoice_payment(uuid, uuid, text)
TO service_role;
