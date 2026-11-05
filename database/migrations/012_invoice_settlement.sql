
ALTER TABLE public.payments
ADD CONSTRAINT payments_invoice_hospital_fk
FOREIGN KEY (hospital_id, invoice_id)
REFERENCES public.invoices(hospital_id, id);

CREATE OR REPLACE FUNCTION public.settle_invoice_payment(
    p_payment_id UUID,
    p_hospital_id UUID,
    p_provider_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_payment public.payments%ROWTYPE;
    v_invoice public.invoices%ROWTYPE;
    v_patient_profile_id UUID;
    v_new_paid NUMERIC(12,2);
    v_new_balance NUMERIC(12,2);
    v_new_status TEXT;
BEGIN
    SELECT *
    INTO v_payment
    FROM public.payments
    WHERE id = p_payment_id
      AND hospital_id = p_hospital_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment not found';
    END IF;

    IF v_payment.payment_status = 'paid' THEN
        SELECT *
        INTO v_invoice
        FROM public.invoices
        WHERE id = v_payment.invoice_id
          AND hospital_id = p_hospital_id;

        RETURN jsonb_build_object(
            'message', 'Payment already settled',
            'payment_status', 'paid',
            'invoice_id', v_payment.invoice_id,
            'balance_due', v_invoice.balance_due
        );
    END IF;

    IF v_payment.payment_status NOT IN ('pending', 'processing') THEN
        RAISE EXCEPTION 'Payment cannot be settled from its current status';
    END IF;

    IF v_payment.invoice_id IS NULL THEN
        RAISE EXCEPTION 'Payment is not linked to an invoice';
    END IF;

    SELECT i.*, p.profile_id
    INTO v_invoice, v_patient_profile_id
    FROM public.invoices i
    JOIN public.patients p ON p.id = i.patient_id
    WHERE i.id = v_payment.invoice_id
      AND i.hospital_id = p_hospital_id
      AND p.hospital_id = p_hospital_id
    FOR UPDATE OF i;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invoice not found';
    END IF;

    IF v_patient_profile_id <> v_payment.patient_profile_id THEN
        RAISE EXCEPTION 'Payment patient does not match invoice patient';
    END IF;

    IF v_invoice.invoice_status NOT IN ('issued', 'partially_paid') THEN
        RAISE EXCEPTION 'Invoice is not open for payment';
    END IF;

    IF v_payment.amount > v_invoice.balance_due THEN
        RAISE EXCEPTION 'Payment exceeds outstanding invoice balance';
    END IF;

    v_new_paid := v_invoice.amount_paid + v_payment.amount;
    v_new_balance := v_invoice.total_amount - v_new_paid;

    IF v_new_balance < 0 THEN
        RAISE EXCEPTION 'Settlement would create a negative balance';
    END IF;

    v_new_status := CASE
        WHEN v_new_balance = 0 THEN 'paid'
        ELSE 'partially_paid'
    END;

    UPDATE public.invoices
    SET
        amount_paid = v_new_paid,
        balance_due = v_new_balance,
        invoice_status = v_new_status,
        updated_at = NOW()
    WHERE id = v_invoice.id
      AND hospital_id = p_hospital_id;

    UPDATE public.payments
    SET
        payment_status = 'paid',
        paid_at = NOW(),
        updated_at = NOW()
    WHERE id = p_payment_id
      AND hospital_id = p_hospital_id;

    IF v_payment.service_type = 'appointment'
       AND v_payment.service_reference_id IS NOT NULL THEN
        UPDATE public.appointments
        SET payment_status = 'paid',
            updated_at = NOW()
        WHERE id = v_payment.service_reference_id
          AND hospital_id = p_hospital_id;
    END IF;

    RETURN jsonb_build_object(
        'message', 'Payment settled successfully',
        'payment_id', p_payment_id,
        'invoice_id', v_invoice.id,
        'payment_status', 'paid',
        'invoice_status', v_new_status,
        'amount_paid', v_new_paid,
        'balance_due', v_new_balance,
        'provider_reference', p_provider_reference
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.settle_invoice_payment(UUID, UUID, TEXT)
TO service_role;
