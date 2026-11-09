BEGIN;

-- Patient registration is separate from general Afya Smart account signup.
-- A patient can request links to multiple hospitals, with exactly three
-- emergency contacts captured for each hospital-specific registration.
CREATE TABLE IF NOT EXISTS public.patient_registration_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    emergency_contacts JSONB NOT NULL,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','approved','rejected')),
    patient_number TEXT,
    patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT patient_registration_contacts_array
        CHECK (jsonb_typeof(emergency_contacts) = 'array'
               AND jsonb_array_length(emergency_contacts) = 3)
);
CREATE UNIQUE INDEX IF NOT EXISTS patient_registration_one_pending_per_hospital
    ON public.patient_registration_requests(hospital_id, profile_id)
    WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS patient_registration_hospital_status_idx
    ON public.patient_registration_requests(hospital_id, status, created_at);
CREATE INDEX IF NOT EXISTS patient_registration_profile_idx
    ON public.patient_registration_requests(profile_id, created_at DESC);
ALTER TABLE public.patient_registration_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS patient_registration_select_own ON public.patient_registration_requests;
CREATE POLICY patient_registration_select_own ON public.patient_registration_requests
    FOR SELECT TO authenticated USING (profile_id = auth.uid());
DROP POLICY IF EXISTS patient_registration_insert_own ON public.patient_registration_requests;
CREATE POLICY patient_registration_insert_own ON public.patient_registration_requests
    FOR INSERT TO authenticated WITH CHECK (profile_id = auth.uid());
DROP POLICY IF EXISTS patient_registration_staff_select ON public.patient_registration_requests;
CREATE POLICY patient_registration_staff_select ON public.patient_registration_requests
    FOR SELECT TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.hospital_memberships hm
            JOIN public.role_permissions rp ON rp.role_id = hm.role_id
            JOIN public.permissions p ON p.id = rp.permission_id
            WHERE hm.hospital_id = patient_registration_requests.hospital_id
              AND hm.user_id = auth.uid()
              AND hm.membership_status = 'active'
              AND p.code = 'patients.manage'
        )
    );
GRANT SELECT, INSERT ON public.patient_registration_requests TO authenticated;

-- Staff signup creates a pending membership and this reviewable application.
CREATE TABLE IF NOT EXISTS public.staff_applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    membership_id UUID NOT NULL UNIQUE REFERENCES public.hospital_memberships(id) ON DELETE CASCADE,
    application_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (application_status IN ('pending','under_review','approved','rejected')),
    professional_registration_number TEXT,
    professional_body TEXT,
    requested_department TEXT,
    qualifications TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    review_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS staff_applications_status_idx
    ON public.staff_applications(application_status, submitted_at DESC);
ALTER TABLE public.staff_applications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS staff_applications_select_own ON public.staff_applications;
CREATE POLICY staff_applications_select_own ON public.staff_applications
    FOR SELECT TO authenticated USING (
        EXISTS (SELECT 1 FROM public.hospital_memberships hm
                WHERE hm.id = staff_applications.membership_id
                  AND hm.user_id = auth.uid())
    );
DROP POLICY IF EXISTS staff_applications_admin_select ON public.staff_applications;
CREATE POLICY staff_applications_admin_select ON public.staff_applications
    FOR SELECT TO authenticated USING (
        EXISTS (
            SELECT 1 FROM public.hospital_memberships hm
            JOIN public.role_permissions rp ON rp.role_id = hm.role_id
            JOIN public.permissions p ON p.id = rp.permission_id
            WHERE hm.hospital_id = (SELECT hm2.hospital_id FROM public.hospital_memberships hm2 WHERE hm2.id = staff_applications.membership_id)
              AND hm.user_id = auth.uid()
              AND hm.membership_status = 'active'
              AND p.code IN ('staff.view','staff.approve')
        )
    );
GRANT SELECT ON public.staff_applications TO authenticated;

CREATE TABLE IF NOT EXISTS public.staff_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    membership_id UUID NOT NULL UNIQUE REFERENCES public.hospital_memberships(id) ON DELETE CASCADE,
    staff_number TEXT NOT NULL,
    department TEXT,
    job_title TEXT,
    employment_start_date DATE,
    employment_status TEXT NOT NULL DEFAULT 'active'
        CHECK (employment_status IN ('active','on_leave','suspended','terminated')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS staff_profiles_membership_idx
    ON public.staff_profiles(membership_id);
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS staff_profiles_member_select ON public.staff_profiles;
CREATE POLICY staff_profiles_member_select ON public.staff_profiles
    FOR SELECT TO authenticated USING (
        EXISTS (SELECT 1 FROM public.hospital_memberships hm
                WHERE hm.id = staff_profiles.membership_id
                  AND hm.user_id = auth.uid())
        OR EXISTS (
            SELECT 1 FROM public.hospital_memberships target
            JOIN public.hospital_memberships actor ON actor.hospital_id = target.hospital_id
            JOIN public.role_permissions rp ON rp.role_id = actor.role_id
            JOIN public.permissions p ON p.id = rp.permission_id
            WHERE target.id = staff_profiles.membership_id
              AND actor.user_id = auth.uid()
              AND actor.membership_status = 'active'
              AND p.code = 'staff.view'
        )
    );
GRANT SELECT ON public.staff_profiles TO authenticated;

-- Hospital-specific appointment charges are configured by the hospital.
-- No fake default prices are inserted by this migration.
CREATE TABLE IF NOT EXISTS public.hospital_service_fees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
    service_type TEXT NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    currency TEXT NOT NULL DEFAULT 'KES' CHECK (currency = 'KES'),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(hospital_id, service_type)
);
CREATE INDEX IF NOT EXISTS hospital_service_fees_active_idx
    ON public.hospital_service_fees(hospital_id, is_active);
ALTER TABLE public.hospital_service_fees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS hospital_service_fees_member_select ON public.hospital_service_fees;
CREATE POLICY hospital_service_fees_member_select ON public.hospital_service_fees
    FOR SELECT TO authenticated USING (
        public.has_active_hospital_membership(hospital_id)
        OR EXISTS (SELECT 1 FROM public.patients pt
                   WHERE pt.hospital_id = hospital_service_fees.hospital_id
                     AND pt.profile_id = auth.uid()
                     AND pt.patient_status = 'active')
    );
GRANT SELECT ON public.hospital_service_fees TO authenticated;

COMMIT;
