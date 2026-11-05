
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payments_select_own_or_authorized_staff ON public.payments;
DROP POLICY IF EXISTS payment_transactions_select_own_or_authorized_staff ON public.payment_transactions;
DROP POLICY IF EXISTS payment_refunds_select_own_or_authorized_staff ON public.payment_refunds;

GRANT SELECT ON public.payments TO authenticated;
GRANT SELECT ON public.payment_transactions TO authenticated;
GRANT SELECT ON public.payment_refunds TO authenticated;

CREATE POLICY payments_select_own_or_authorized_staff
ON public.payments
FOR SELECT
TO authenticated
USING (
    patient_profile_id = auth.uid()
    OR EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.role_permissions rp
            ON rp.role_id = hm.role_id
        JOIN public.permissions perm
            ON perm.id = rp.permission_id
        WHERE hm.hospital_id = payments.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND perm.code = 'payments.view'
    )
);

CREATE POLICY payment_transactions_select_own_or_authorized_staff
ON public.payment_transactions
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.payments p
        WHERE p.id = payment_transactions.payment_id
          AND (
              p.patient_profile_id = auth.uid()
              OR EXISTS (
                  SELECT 1
                  FROM public.hospital_memberships hm
                  JOIN public.role_permissions rp
                      ON rp.role_id = hm.role_id
                  JOIN public.permissions perm
                      ON perm.id = rp.permission_id
                  WHERE hm.hospital_id = p.hospital_id
                    AND hm.user_id = auth.uid()
                    AND hm.membership_status = 'active'
                    AND perm.code = 'payments.view'
              )
          )
    )
);

CREATE POLICY payment_refunds_select_own_or_authorized_staff
ON public.payment_refunds
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.payments p
        WHERE p.id = payment_refunds.payment_id
          AND (
              p.patient_profile_id = auth.uid()
              OR EXISTS (
                  SELECT 1
                  FROM public.hospital_memberships hm
                  JOIN public.role_permissions rp
                      ON rp.role_id = hm.role_id
                  JOIN public.permissions perm
                      ON perm.id = rp.permission_id
                  WHERE hm.hospital_id = p.hospital_id
                    AND hm.user_id = auth.uid()
                    AND hm.membership_status = 'active'
                    AND perm.code = 'payments.view'
              )
          )
    )
);
