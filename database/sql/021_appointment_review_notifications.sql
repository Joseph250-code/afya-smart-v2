BEGIN;

-- Appointment review and counter-proposal fields.
ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS proposed_appointment_date DATE,
    ADD COLUMN IF NOT EXISTS proposed_start_time TIME,
    ADD COLUMN IF NOT EXISTS proposed_end_time TIME,
    ADD COLUMN IF NOT EXISTS decision_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS decision_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS decline_reason TEXT;

ALTER TABLE public.appointments
    DROP CONSTRAINT IF EXISTS appointments_status_check;

ALTER TABLE public.appointments
    ADD CONSTRAINT appointments_status_check
    CHECK (
        status IN (
            'pending',
            'under_review',
            'reschedule_proposed',
            'confirmed',
            'declined',
            'cancelled',
            'completed',
            'no_show'
        )
    );

-- Only confirmed appointments reserve a doctor's calendar slot.
ALTER TABLE public.appointments
    DROP CONSTRAINT IF EXISTS appointments_doctor_no_overlap;

ALTER TABLE public.appointments
    ADD CONSTRAINT appointments_doctor_no_overlap
    EXCLUDE USING gist (
        doctor_membership_id WITH =,
        appointment_date WITH =,
        (
            tsrange(
                appointment_date + start_time,
                appointment_date + end_time,
                '[)'
            )
        ) WITH &&
    )
    WHERE (status = 'confirmed');

CREATE INDEX IF NOT EXISTS idx_appointments_doctor_review
ON public.appointments (hospital_id, doctor_membership_id, status, appointment_date);

-- Ensure each prescribed medicine can be linked to the hospital catalogue.
ALTER TABLE public.prescription_items
    ADD COLUMN IF NOT EXISTS medicine_id UUID
    REFERENCES public.pharmacy_medicines(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_prescription_items_medicine
ON public.prescription_items (medicine_id);

-- Backfill legacy prescription items only when their medicine name matches
-- exactly one active catalogue medicine in the prescription's hospital.
WITH exact_matches AS (
    SELECT
        pi.id AS prescription_item_id,
        MIN(pm.id) AS medicine_id,
        COUNT(*) AS match_count
    FROM public.prescription_items pi
    JOIN public.prescriptions pr ON pr.id = pi.prescription_id
    JOIN public.pharmacy_medicines pm
      ON pm.hospital_id = pr.hospital_id
     AND pm.is_active = TRUE
     AND LOWER(TRIM(pm.medicine_name)) = LOWER(TRIM(pi.medicine_name))
    WHERE pi.medicine_id IS NULL
    GROUP BY pi.id
    HAVING COUNT(*) = 1
)
UPDATE public.prescription_items pi
SET medicine_id = exact_matches.medicine_id
FROM exact_matches
WHERE pi.id = exact_matches.prescription_item_id;

-- Laboratory result review and release workflow.
ALTER TABLE public.laboratory_results
    ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending_review',
    ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

ALTER TABLE public.laboratory_results
    DROP CONSTRAINT IF EXISTS laboratory_results_review_status_check;
ALTER TABLE public.laboratory_results
    ADD CONSTRAINT laboratory_results_review_status_check
    CHECK (review_status IN ('pending_review', 'released', 'rejected'));

ALTER TABLE public.laboratory_results
    DROP CONSTRAINT IF EXISTS laboratory_results_status_check;
ALTER TABLE public.laboratory_results
    ADD CONSTRAINT laboratory_results_status_check
    CHECK (result_status IN ('normal', 'abnormal', 'critical', 'pending_review', 'demo_only'));

CREATE INDEX IF NOT EXISTS idx_laboratory_results_review
ON public.laboratory_results (hospital_id, review_status, created_at DESC);

-- Hospital-specific permission overrides. Global role templates remain the
-- fallback until a hospital administrator explicitly customizes a role.
CREATE TABLE IF NOT EXISTS public.hospital_role_permission_overrides (
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (hospital_id, role_id)
);

CREATE TABLE IF NOT EXISTS public.hospital_role_permissions (
    hospital_id UUID NOT NULL,
    role_id UUID NOT NULL,
    permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (hospital_id, role_id, permission_id),
    FOREIGN KEY (hospital_id, role_id)
        REFERENCES public.hospital_role_permission_overrides(hospital_id, role_id)
        ON DELETE CASCADE
);

ALTER TABLE public.hospital_role_permission_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_role_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS hospital_role_overrides_member_select
ON public.hospital_role_permission_overrides;
CREATE POLICY hospital_role_overrides_member_select
ON public.hospital_role_permission_overrides
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.hospital_memberships hm
        WHERE hm.hospital_id = hospital_role_permission_overrides.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
    )
);

DROP POLICY IF EXISTS hospital_role_permissions_member_select
ON public.hospital_role_permissions;
CREATE POLICY hospital_role_permissions_member_select
ON public.hospital_role_permissions
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.hospital_memberships hm
        WHERE hm.hospital_id = hospital_role_permissions.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
    )
);

GRANT SELECT ON public.hospital_role_permission_overrides TO authenticated;
GRANT SELECT ON public.hospital_role_permissions TO authenticated;
GRANT ALL ON public.hospital_role_permission_overrides TO service_role;
GRANT ALL ON public.hospital_role_permissions TO service_role;

CREATE OR REPLACE FUNCTION public.set_hospital_role_permissions(
    p_hospital_id UUID,
    p_role_id UUID,
    p_permission_codes TEXT[],
    p_actor_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role_code TEXT;
    v_requested_count INTEGER;
    v_matched_count INTEGER;
BEGIN
    IF p_hospital_id IS NULL OR p_role_id IS NULL OR p_actor_id IS NULL THEN
        RAISE EXCEPTION 'Hospital, role and acting administrator are required';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.roles admin_role ON admin_role.id = hm.role_id
        WHERE hm.hospital_id = p_hospital_id
          AND hm.user_id = p_actor_id
          AND hm.membership_status = 'active'
          AND admin_role.code = 'hospital_admin'
          AND admin_role.role_scope = 'hospital'
    ) THEN
        RAISE EXCEPTION 'Only an active hospital administrator can configure hospital role permissions';
    END IF;

    SELECT code INTO v_role_code
    FROM public.roles
    WHERE id = p_role_id
      AND role_scope = 'hospital';

    IF v_role_code IS NULL THEN
        RAISE EXCEPTION 'Hospital role template not found';
    END IF;

    IF v_role_code = 'hospital_admin'
       AND NOT (
           ARRAY['hospitals.view','staff.manage','memberships.manage','audit_logs.view']::TEXT[]
           <@ COALESCE(p_permission_codes, ARRAY[]::TEXT[])
       ) THEN
        RAISE EXCEPTION 'Hospital administrators must retain hospital viewing, staff management, membership management and audit-log access';
    END IF;

    v_requested_count := COALESCE(array_length(p_permission_codes, 1), 0);
    SELECT COUNT(DISTINCT code)::INTEGER
    INTO v_matched_count
    FROM public.permissions
    WHERE code = ANY(COALESCE(p_permission_codes, ARRAY[]::TEXT[]));

    IF v_requested_count <> v_matched_count THEN
        RAISE EXCEPTION 'One or more requested permission codes are invalid';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.permissions
        WHERE code = ANY(COALESCE(p_permission_codes, ARRAY[]::TEXT[]))
          AND code LIKE 'platform.%'
    ) THEN
        RAISE EXCEPTION 'Platform-level permissions cannot be assigned to hospital roles';
    END IF;

    INSERT INTO public.hospital_role_permission_overrides (
        hospital_id, role_id, updated_by, updated_at
    )
    VALUES (p_hospital_id, p_role_id, p_actor_id, NOW())
    ON CONFLICT (hospital_id, role_id)
    DO UPDATE SET updated_by = EXCLUDED.updated_by, updated_at = NOW();

    DELETE FROM public.hospital_role_permissions
    WHERE hospital_id = p_hospital_id
      AND role_id = p_role_id;

    INSERT INTO public.hospital_role_permissions (
        hospital_id, role_id, permission_id, created_by
    )
    SELECT p_hospital_id, p_role_id, perm.id, p_actor_id
    FROM public.permissions perm
    WHERE perm.code = ANY(COALESCE(p_permission_codes, ARRAY[]::TEXT[]));

    RETURN jsonb_build_object(
        'success', TRUE,
        'hospital_id', p_hospital_id,
        'role_id', p_role_id,
        'role_code', v_role_code,
        'permissions', COALESCE(p_permission_codes, ARRAY[]::TEXT[])
    );
END;
$$;

REVOKE ALL ON FUNCTION public.set_hospital_role_permissions(UUID, UUID, TEXT[], UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_hospital_role_permissions(UUID, UUID, TEXT[], UUID)
TO service_role;

-- Persistent in-app notifications. The API always scopes reads and updates
-- to recipient_id; hospital_id is retained for operational filtering.
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID REFERENCES public.hospitals(id) ON DELETE CASCADE,
    recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    notification_type TEXT NOT NULL DEFAULT 'general',
    entity_type TEXT,
    entity_id UUID,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
ON public.notifications (recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
ON public.notifications (recipient_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_recipient_select
ON public.notifications;
CREATE POLICY notifications_recipient_select
ON public.notifications
FOR SELECT
TO authenticated
USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS notifications_recipient_update
ON public.notifications;
CREATE POLICY notifications_recipient_update
ON public.notifications
FOR UPDATE
TO authenticated
USING (recipient_id = auth.uid())
WITH CHECK (recipient_id = auth.uid());

GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

-- Allow patients to view only their own laboratory requests/results through
-- the backend's ownership checks, and allow doctors to view their hospital's
-- relevant laboratory work.
INSERT INTO public.permissions (code, name, description)
VALUES
    ('pharmacy.view', 'View pharmacy catalogue',
     'View active medicine catalogue items for prescribing.'),
    ('laboratory.view', 'View laboratory records',
     'View laboratory requests and released results permitted for the assigned role.'),
    ('laboratory.create', 'Create laboratory requests',
     'Create laboratory test requests for patients in the assigned hospital.'),
    ('laboratory.review', 'Review laboratory results',
     'Review and release laboratory results for clinical use.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code = 'laboratory.view'
WHERE r.role_scope = 'hospital'
  AND r.code IN ('patient', 'doctor', 'nurse', 'lab_technician', 'hospital_admin')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code = 'laboratory.create'
WHERE r.role_scope = 'hospital'
  AND r.code IN ('doctor', 'nurse', 'hospital_admin')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code = 'laboratory.review'
WHERE r.role_scope = 'hospital'
  AND r.code IN ('doctor', 'hospital_admin')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code = 'pharmacy.view'
WHERE r.role_scope = 'hospital'
  AND r.code IN ('doctor', 'hospital_admin', 'pharmacist')
ON CONFLICT (role_id, permission_id) DO NOTHING;


-- Billing privacy: only the patient who owns a record or an active
-- hospital administrator may read hospital-wide financial records.
DROP POLICY IF EXISTS invoices_staff_select ON public.invoices;
CREATE POLICY invoices_staff_select
ON public.invoices
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.roles r ON r.id = hm.role_id
        WHERE hm.hospital_id = invoices.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND r.code = 'hospital_admin'
          AND r.role_scope = 'hospital'
    )
);

DROP POLICY IF EXISTS invoice_items_staff_select ON public.invoice_items;
CREATE POLICY invoice_items_staff_select
ON public.invoice_items
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.invoices i
        JOIN public.hospital_memberships hm
          ON hm.hospital_id = i.hospital_id
        JOIN public.roles r ON r.id = hm.role_id
        WHERE i.id = invoice_items.invoice_id
          AND i.hospital_id = invoice_items.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND r.code = 'hospital_admin'
          AND r.role_scope = 'hospital'
    )
);

DROP POLICY IF EXISTS payments_select_own_or_authorized_staff ON public.payments;
CREATE POLICY payments_select_own_or_authorized_staff
ON public.payments
FOR SELECT
TO authenticated
USING (
    patient_profile_id = auth.uid()
    OR EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.roles r ON r.id = hm.role_id
        WHERE hm.hospital_id = payments.hospital_id
          AND hm.user_id = auth.uid()
          AND hm.membership_status = 'active'
          AND r.code = 'hospital_admin'
          AND r.role_scope = 'hospital'
    )
);

DROP POLICY IF EXISTS payment_transactions_select_own_or_authorized_staff
ON public.payment_transactions;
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
                  JOIN public.roles r ON r.id = hm.role_id
                  WHERE hm.hospital_id = p.hospital_id
                    AND hm.user_id = auth.uid()
                    AND hm.membership_status = 'active'
                    AND r.code = 'hospital_admin'
                    AND r.role_scope = 'hospital'
              )
          )
    )
);

DROP POLICY IF EXISTS payment_refunds_select_own_or_authorized_staff
ON public.payment_refunds;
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
                  JOIN public.roles r ON r.id = hm.role_id
                  WHERE hm.hospital_id = p.hospital_id
                    AND hm.user_id = auth.uid()
                    AND hm.membership_status = 'active'
                    AND r.code = 'hospital_admin'
                    AND r.role_scope = 'hospital'
              )
          )
    )
);


-- Prevent expired or non-issued prescriptions from being dispensed, including
-- calls made directly against the database RPC rather than through Flask.
CREATE OR REPLACE FUNCTION public.guard_prescription_dispensing()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.dispensing_status = 'dispensed'
       AND OLD.dispensing_status IS DISTINCT FROM NEW.dispensing_status THEN
        IF NEW.prescription_status <> 'issued' THEN
            RAISE EXCEPTION 'Only issued prescriptions can be dispensed';
        END IF;

        IF NEW.valid_until IS NOT NULL
           AND NEW.valid_until < CURRENT_DATE THEN
            RAISE EXCEPTION 'Expired prescriptions cannot be dispensed';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_prescription_dispensing
ON public.prescriptions;

CREATE TRIGGER trg_guard_prescription_dispensing
BEFORE UPDATE OF dispensing_status
ON public.prescriptions
FOR EACH ROW
EXECUTE FUNCTION public.guard_prescription_dispensing();

COMMIT;
