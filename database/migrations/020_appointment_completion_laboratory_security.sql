-- Afya Smart V2
-- Migration 020: Appointment completion and laboratory access/release workflow
-- Apply in Supabase SQL Editor after reviewing against a staging project first.
-- This migration is additive. It does not alter invoice/payment settlement logic.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Appointment completion metadata
-- ---------------------------------------------------------------------------

ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS completed_at timestamptz,
    ADD COLUMN IF NOT EXISTS completed_by uuid;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'appointments_completed_by_fkey'
          AND conrelid = 'public.appointments'::regclass
    ) THEN
        ALTER TABLE public.appointments
            ADD CONSTRAINT appointments_completed_by_fkey
            FOREIGN KEY (completed_by)
            REFERENCES public.profiles(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'appointments_completed_requires_timestamp'
          AND conrelid = 'public.appointments'::regclass
    ) THEN
        ALTER TABLE public.appointments
            ADD CONSTRAINT appointments_completed_requires_timestamp
            CHECK (status <> 'completed' OR completed_at IS NOT NULL)
            NOT VALID;
    END IF;
END
$$;

-- Preserve already-completed appointments by backfilling their timestamp.
UPDATE public.appointments
SET completed_at = COALESCE(completed_at, updated_at, created_at, now())
WHERE status = 'completed'
  AND completed_at IS NULL;

ALTER TABLE public.appointments
    VALIDATE CONSTRAINT appointments_completed_requires_timestamp;


-- ---------------------------------------------------------------------------
-- 2. Laboratory result review and release metadata
-- ---------------------------------------------------------------------------

ALTER TABLE public.laboratory_results
    ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'pending_review',
    ADD COLUMN IF NOT EXISTS reviewed_by uuid,
    ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
    ADD COLUMN IF NOT EXISTS released_by uuid,
    ADD COLUMN IF NOT EXISTS released_at timestamptz;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'laboratory_results_review_status_check'
          AND conrelid = 'public.laboratory_results'::regclass
    ) THEN
        ALTER TABLE public.laboratory_results
            ADD CONSTRAINT laboratory_results_review_status_check
            CHECK (review_status IN (
                'pending_review', 'reviewed', 'released', 'rejected'
            )) NOT VALID;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'laboratory_results_reviewed_by_fkey'
          AND conrelid = 'public.laboratory_results'::regclass
    ) THEN
        ALTER TABLE public.laboratory_results
            ADD CONSTRAINT laboratory_results_reviewed_by_fkey
            FOREIGN KEY (reviewed_by)
            REFERENCES public.profiles(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'laboratory_results_released_by_fkey'
          AND conrelid = 'public.laboratory_results'::regclass
    ) THEN
        ALTER TABLE public.laboratory_results
            ADD CONSTRAINT laboratory_results_released_by_fkey
            FOREIGN KEY (released_by)
            REFERENCES public.profiles(id)
            ON DELETE SET NULL;
    END IF;
END
$$;

ALTER TABLE public.laboratory_results
    VALIDATE CONSTRAINT laboratory_results_review_status_check;


-- ---------------------------------------------------------------------------
-- 3. Central permission resolver
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.has_hospital_permission(
    p_hospital_id uuid,
    p_permission_code text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.roles r
          ON r.id = hm.role_id
        JOIN public.permissions p
          ON p.code = p_permission_code
        WHERE hm.hospital_id = p_hospital_id
          AND hm.user_id = (SELECT auth.uid())
          AND hm.membership_status = 'active'
          AND r.role_scope = 'hospital'
          AND (
              (
                  EXISTS (
                      SELECT 1
                      FROM public.hospital_role_permission_overrides o
                      WHERE o.hospital_id = hm.hospital_id
                        AND o.role_id = hm.role_id
                  )
                  AND EXISTS (
                      SELECT 1
                      FROM public.hospital_role_permissions hp
                      WHERE hp.hospital_id = hm.hospital_id
                        AND hp.role_id = hm.role_id
                        AND hp.permission_id = p.id
                  )
              )
              OR
              (
                  NOT EXISTS (
                      SELECT 1
                      FROM public.hospital_role_permission_overrides o
                      WHERE o.hospital_id = hm.hospital_id
                        AND o.role_id = hm.role_id
                  )
                  AND EXISTS (
                      SELECT 1
                      FROM public.role_permissions rp
                      WHERE rp.role_id = hm.role_id
                        AND rp.permission_id = p.id
                  )
              )
          )
    );
$function$;

REVOKE ALL ON FUNCTION public.has_hospital_permission(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_hospital_permission(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.has_hospital_permission(uuid, text) TO authenticated;


-- ---------------------------------------------------------------------------
-- 4. Appointment completion guard
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_appointment_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_actor uuid;
    v_is_assigned_doctor boolean;
BEGIN
    v_actor := (SELECT auth.uid());

    IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
        IF OLD.status <> 'confirmed' THEN
            RAISE EXCEPTION 'Only confirmed appointments can be completed'
                USING ERRCODE = 'check_violation';
        END IF;

        NEW.completed_at := COALESCE(NEW.completed_at, now());

        IF v_actor IS NOT NULL THEN
            SELECT EXISTS (
                SELECT 1
                FROM public.hospital_memberships hm
                JOIN public.roles r ON r.id = hm.role_id
                WHERE hm.id = NEW.doctor_membership_id
                  AND hm.hospital_id = NEW.hospital_id
                  AND hm.user_id = v_actor
                  AND hm.membership_status = 'active'
                  AND r.code = 'doctor'
            )
            INTO v_is_assigned_doctor;

            IF NOT (
                v_is_assigned_doctor
                OR (
                    public.is_hospital_admin(NEW.hospital_id)
                    AND public.has_hospital_permission(
                        NEW.hospital_id, 'appointments.manage'
                    )
                )
                OR public.is_platform_admin()
            ) THEN
                RAISE EXCEPTION 'Only the assigned doctor or an authorised administrator can complete this appointment'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;

            IF NOT (
                v_is_assigned_doctor
                AND public.has_hospital_permission(
                    NEW.hospital_id, 'appointments.manage'
                )
            )
            AND NOT (
                public.is_hospital_admin(NEW.hospital_id)
                AND public.has_hospital_permission(
                    NEW.hospital_id, 'appointments.manage'
                )
            )
            AND NOT public.is_platform_admin() THEN
                RAISE EXCEPTION 'Missing appointment management permission'
                    USING ERRCODE = 'insufficient_privilege';
            END IF;

            NEW.completed_by := COALESCE(NEW.completed_by, v_actor);
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_appointment_completion
    ON public.appointments;

CREATE TRIGGER trg_guard_appointment_completion
BEFORE UPDATE OF status ON public.appointments
FOR EACH ROW
EXECUTE FUNCTION public.guard_appointment_completion();


-- ---------------------------------------------------------------------------
-- 5. Laboratory result consistency and review lifecycle guard
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.guard_laboratory_result_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_request_hospital uuid;
    v_request_patient uuid;
    v_actor uuid;
BEGIN
    v_actor := (SELECT auth.uid());

    SELECT lr.hospital_id, lr.patient_id
      INTO v_request_hospital, v_request_patient
    FROM public.laboratory_requests lr
    WHERE lr.id = NEW.request_id;

    IF v_request_hospital IS NULL
       OR v_request_hospital <> NEW.hospital_id
       OR v_request_patient <> NEW.patient_id THEN
        RAISE EXCEPTION 'Laboratory result must match its request hospital and patient'
            USING ERRCODE = 'check_violation';
    END IF;

    IF TG_OP = 'INSERT' THEN
        NEW.review_status := COALESCE(NEW.review_status, 'pending_review');
        IF NEW.review_status <> 'pending_review' THEN
            RAISE EXCEPTION 'New laboratory results must enter pending_review'
                USING ERRCODE = 'check_violation';
        END IF;
    ELSE
        IF NEW.review_status IS DISTINCT FROM OLD.review_status THEN
            IF NEW.review_status = 'reviewed' THEN
                IF OLD.review_status <> 'pending_review' THEN
                    RAISE EXCEPTION 'Only pending results can be marked reviewed'
                        USING ERRCODE = 'check_violation';
                END IF;
                NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
                NEW.reviewed_by := COALESCE(NEW.reviewed_by, v_actor);
            ELSIF NEW.review_status = 'released' THEN
                IF OLD.review_status <> 'reviewed' THEN
                    RAISE EXCEPTION 'A result must be reviewed before release'
                        USING ERRCODE = 'check_violation';
                END IF;
                NEW.released_at := COALESCE(NEW.released_at, now());
                NEW.released_by := COALESCE(NEW.released_by, v_actor);
            ELSIF NEW.review_status = 'rejected' THEN
                IF OLD.review_status NOT IN ('pending_review', 'reviewed') THEN
                    RAISE EXCEPTION 'This result cannot be rejected from its current state'
                        USING ERRCODE = 'check_violation';
                END IF;
                NEW.reviewed_at := COALESCE(NEW.reviewed_at, now());
                NEW.reviewed_by := COALESCE(NEW.reviewed_by, v_actor);
            ELSE
                RAISE EXCEPTION 'Invalid laboratory review transition'
                    USING ERRCODE = 'check_violation';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_guard_laboratory_result_workflow
    ON public.laboratory_results;

CREATE TRIGGER trg_guard_laboratory_result_workflow
BEFORE INSERT OR UPDATE ON public.laboratory_results
FOR EACH ROW
EXECUTE FUNCTION public.guard_laboratory_result_workflow();


-- ---------------------------------------------------------------------------
-- 6. Row Level Security policies
-- ---------------------------------------------------------------------------

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laboratory_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laboratory_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS afya_appointments_select ON public.appointments;
DROP POLICY IF EXISTS afya_appointments_insert ON public.appointments;
DROP POLICY IF EXISTS afya_appointments_update ON public.appointments;

CREATE POLICY afya_appointments_select
ON public.appointments
FOR SELECT
TO authenticated
USING (
    public.is_platform_admin()
    OR EXISTS (
        SELECT 1
        FROM public.patients p
        WHERE p.id = appointments.patient_id
          AND p.hospital_id = appointments.hospital_id
          AND p.profile_id = (SELECT auth.uid())
    )
    OR (
        public.has_hospital_permission(
            appointments.hospital_id, 'appointments.view'
        )
        AND (
            public.is_hospital_admin(appointments.hospital_id)
            OR NOT public.has_active_hospital_role(
                appointments.hospital_id, 'doctor'
            )
            OR EXISTS (
                SELECT 1
                FROM public.hospital_memberships hm
                JOIN public.roles r ON r.id = hm.role_id
                WHERE hm.id = appointments.doctor_membership_id
                  AND hm.hospital_id = appointments.hospital_id
                  AND hm.user_id = (SELECT auth.uid())
                  AND hm.membership_status = 'active'
                  AND r.code = 'doctor'
            )
        )
    )
);

CREATE POLICY afya_appointments_insert
ON public.appointments
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_platform_admin()
    OR (
        status = 'pending'
        AND payment_status = 'pending'
        AND (created_by IS NULL OR created_by = (SELECT auth.uid()))
        AND EXISTS (
            SELECT 1
            FROM public.patients p
            WHERE p.id = appointments.patient_id
              AND p.hospital_id = appointments.hospital_id
              AND p.profile_id = (SELECT auth.uid())
        )
        AND EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            JOIN public.roles r ON r.id = hm.role_id
            WHERE hm.id = appointments.doctor_membership_id
              AND hm.hospital_id = appointments.hospital_id
              AND hm.membership_status = 'active'
              AND r.code = 'doctor'
        )
    )
    OR (
        public.has_hospital_permission(
            appointments.hospital_id, 'appointments.manage'
        )
        AND public.has_active_hospital_membership(appointments.hospital_id)
    )
);

CREATE POLICY afya_appointments_update
ON public.appointments
FOR UPDATE
TO authenticated
USING (
    public.is_platform_admin()
    OR (
        public.is_hospital_admin(appointments.hospital_id)
        AND public.has_hospital_permission(
            appointments.hospital_id, 'appointments.manage'
        )
    )
    OR (
        public.has_hospital_permission(
            appointments.hospital_id, 'appointments.manage'
        )
        AND EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            JOIN public.roles r ON r.id = hm.role_id
            WHERE hm.id = appointments.doctor_membership_id
              AND hm.hospital_id = appointments.hospital_id
              AND hm.user_id = (SELECT auth.uid())
              AND hm.membership_status = 'active'
              AND r.code = 'doctor'
        )
    )
)
WITH CHECK (
    public.is_platform_admin()
    OR (
        public.is_hospital_admin(appointments.hospital_id)
        AND public.has_hospital_permission(
            appointments.hospital_id, 'appointments.manage'
        )
    )
    OR (
        public.has_hospital_permission(
            appointments.hospital_id, 'appointments.manage'
        )
        AND EXISTS (
            SELECT 1
            FROM public.hospital_memberships hm
            JOIN public.roles r ON r.id = hm.role_id
            WHERE hm.id = appointments.doctor_membership_id
              AND hm.hospital_id = appointments.hospital_id
              AND hm.user_id = (SELECT auth.uid())
              AND hm.membership_status = 'active'
              AND r.code = 'doctor'
        )
    )
);

DROP POLICY IF EXISTS afya_lab_requests_select
    ON public.laboratory_requests;
DROP POLICY IF EXISTS afya_lab_requests_insert
    ON public.laboratory_requests;
DROP POLICY IF EXISTS afya_lab_requests_update
    ON public.laboratory_requests;

CREATE POLICY afya_lab_requests_select
ON public.laboratory_requests
FOR SELECT
TO authenticated
USING (
    public.is_platform_admin()
    OR EXISTS (
        SELECT 1
        FROM public.patients p
        WHERE p.id = laboratory_requests.patient_id
          AND p.hospital_id = laboratory_requests.hospital_id
          AND p.profile_id = (SELECT auth.uid())
    )
    OR public.has_hospital_permission(
        laboratory_requests.hospital_id, 'laboratory.view'
    )
);

CREATE POLICY afya_lab_requests_insert
ON public.laboratory_requests
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_platform_admin()
    OR (
        public.has_hospital_permission(
            laboratory_requests.hospital_id, 'laboratory.create'
        )
        AND requested_by = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1
            FROM public.patients p
            WHERE p.id = laboratory_requests.patient_id
              AND p.hospital_id = laboratory_requests.hospital_id
        )
        AND (
            laboratory_requests.appointment_id IS NULL
            OR EXISTS (
                SELECT 1
                FROM public.appointments a
                JOIN public.hospital_memberships hm
                  ON hm.id = a.doctor_membership_id
                JOIN public.roles r
                  ON r.id = hm.role_id
                WHERE a.id = laboratory_requests.appointment_id
                  AND a.hospital_id = laboratory_requests.hospital_id
                  AND a.patient_id = laboratory_requests.patient_id
                  AND hm.user_id = (SELECT auth.uid())
                  AND hm.membership_status = 'active'
                  AND r.code = 'doctor'
            )
        )
    )
);

CREATE POLICY afya_lab_requests_update
ON public.laboratory_requests
FOR UPDATE
TO authenticated
USING (
    public.is_platform_admin()
    OR public.has_hospital_permission(
        laboratory_requests.hospital_id, 'laboratory.manage'
    )
)
WITH CHECK (
    public.is_platform_admin()
    OR public.has_hospital_permission(
        laboratory_requests.hospital_id, 'laboratory.manage'
    )
);

DROP POLICY IF EXISTS afya_lab_results_select
    ON public.laboratory_results;
DROP POLICY IF EXISTS afya_lab_results_insert
    ON public.laboratory_results;
DROP POLICY IF EXISTS afya_lab_results_update
    ON public.laboratory_results;

CREATE POLICY afya_lab_results_select
ON public.laboratory_results
FOR SELECT
TO authenticated
USING (
    public.is_platform_admin()
    OR (
        review_status = 'released'
        AND EXISTS (
            SELECT 1
            FROM public.patients p
            WHERE p.id = laboratory_results.patient_id
              AND p.hospital_id = laboratory_results.hospital_id
              AND p.profile_id = (SELECT auth.uid())
        )
    )
    OR public.has_hospital_permission(
        laboratory_results.hospital_id, 'laboratory.view'
    )
);

CREATE POLICY afya_lab_results_insert
ON public.laboratory_results
FOR INSERT
TO authenticated
WITH CHECK (
    public.is_platform_admin()
    OR (
        public.has_hospital_permission(
            laboratory_results.hospital_id, 'laboratory.manage'
        )
        AND recorded_by = (SELECT auth.uid())
        AND review_status = 'pending_review'
        AND EXISTS (
            SELECT 1
            FROM public.laboratory_requests lr
            WHERE lr.id = laboratory_results.request_id
              AND lr.hospital_id = laboratory_results.hospital_id
              AND lr.patient_id = laboratory_results.patient_id
        )
    )
);

CREATE POLICY afya_lab_results_update
ON public.laboratory_results
FOR UPDATE
TO authenticated
USING (
    public.is_platform_admin()
    OR public.has_hospital_permission(
        laboratory_results.hospital_id, 'laboratory.manage'
    )
)
WITH CHECK (
    public.is_platform_admin()
    OR public.has_hospital_permission(
        laboratory_results.hospital_id, 'laboratory.manage'
    )
);

-- Intentionally no DELETE policies are created for these clinical records.
-- Existing table grants do not override RLS.

COMMIT;

NOTIFY pgrst, 'reload schema';
