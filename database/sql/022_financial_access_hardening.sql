BEGIN;

-- Receptionists and pharmacists do not receive hospital-wide financial
-- visibility by default. An explicitly granted payments.view permission
-- remains available for a separately authorised finance role.
DELETE FROM public.role_permissions rp
USING public.roles r, public.permissions p
WHERE rp.role_id = r.id AND rp.permission_id = p.id
  AND r.code IN ('receptionist', 'pharmacist')
  AND p.code = 'payments.view';

-- Hospital administrators retain access by role, while finance staff must
-- hold the explicit payments.view permission in that same hospital.
DROP POLICY IF EXISTS invoices_staff_select ON public.invoices;
CREATE POLICY invoices_staff_select ON public.invoices
FOR SELECT TO authenticated USING (
    EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.roles r ON r.id = hm.role_id
        WHERE hm.hospital_id = invoices.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND r.code = 'hospital_admin'
    )
    OR EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.role_permissions rp ON rp.role_id = hm.role_id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE hm.hospital_id = invoices.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND p.code = 'payments.view'
    )
);

DROP POLICY IF EXISTS invoice_items_staff_select ON public.invoice_items;
CREATE POLICY invoice_items_staff_select ON public.invoice_items
FOR SELECT TO authenticated USING (
    EXISTS (
        SELECT 1 FROM public.invoices i
        WHERE i.id = invoice_items.invoice_id
          AND i.hospital_id = invoice_items.hospital_id
          AND (
            EXISTS (
                SELECT 1 FROM public.hospital_memberships hm
                JOIN public.roles r ON r.id = hm.role_id
                WHERE hm.hospital_id = i.hospital_id
                  AND hm.user_id = auth.uid()
                  AND hm.membership_status = 'active'
                  AND r.code = 'hospital_admin'
            )
            OR EXISTS (
                SELECT 1 FROM public.hospital_memberships hm
                JOIN public.role_permissions rp ON rp.role_id = hm.role_id
                JOIN public.permissions p ON p.id = rp.permission_id
                WHERE hm.hospital_id = i.hospital_id
                  AND hm.user_id = auth.uid()
                  AND hm.membership_status = 'active'
                  AND p.code = 'payments.view'
            )
          )
    )
);

DROP POLICY IF EXISTS payments_select_own_or_authorized_staff ON public.payments;
CREATE POLICY payments_select_own_or_authorized_staff ON public.payments
FOR SELECT TO authenticated USING (
    patient_profile_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.hospital_memberships hm
        JOIN public.roles r ON r.id = hm.role_id
        WHERE hm.hospital_id = payments.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND r.code = 'hospital_admin'
    )
    OR EXISTS (
        SELECT 1 FROM public.hospital_memberships hm
        JOIN public.role_permissions rp ON rp.role_id = hm.role_id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE hm.hospital_id = payments.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND p.code = 'payments.view'
    )
);

COMMIT;
