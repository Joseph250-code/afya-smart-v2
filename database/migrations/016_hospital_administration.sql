
-- ============================================================
-- 016_hospital_administration.sql
-- Afya Smart V2
-- Platform and hospital administration
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Platform administrator assignments
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.platform_admin_assignments (
    profile_id UUID PRIMARY KEY
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    assigned_by UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ------------------------------------------------------------
-- 2. Hospital departments
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL
        REFERENCES public.hospitals(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    code TEXT,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    head_profile_id UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_by UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT departments_status_check
        CHECK (status IN ('active', 'inactive'))
);

CREATE UNIQUE INDEX IF NOT EXISTS departments_hospital_name_unique
    ON public.departments (hospital_id, LOWER(name));

CREATE UNIQUE INDEX IF NOT EXISTS departments_hospital_code_unique
    ON public.departments (hospital_id, code)
    WHERE code IS NOT NULL;

CREATE INDEX IF NOT EXISTS departments_hospital_id_idx
    ON public.departments (hospital_id);

CREATE INDEX IF NOT EXISTS hospital_memberships_user_status_idx
    ON public.hospital_memberships (user_id, membership_status);

CREATE INDEX IF NOT EXISTS hospital_memberships_hospital_status_idx
    ON public.hospital_memberships (hospital_id, membership_status);


-- ------------------------------------------------------------
-- 3. Enable row-level security
-- ------------------------------------------------------------

ALTER TABLE public.platform_admin_assignments
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.departments
    ENABLE ROW LEVEL SECURITY;


-- ------------------------------------------------------------
-- 4. Security helper functions
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments pa
        WHERE pa.profile_id = (SELECT auth.uid())
    );
$$;


CREATE OR REPLACE FUNCTION public.is_hospital_admin(
    p_hospital_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        JOIN public.roles r
            ON r.id = hm.role_id
        WHERE hm.hospital_id = p_hospital_id
          AND hm.user_id = (SELECT auth.uid())
          AND hm.membership_status = 'active'
          AND r.code = 'hospital_admin'
    );
$$;


CREATE OR REPLACE FUNCTION public.has_active_hospital_membership(
    p_hospital_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.hospital_memberships hm
        WHERE hm.hospital_id = p_hospital_id
          AND hm.user_id = (SELECT auth.uid())
          AND hm.membership_status = 'active'
    );
$$;


REVOKE ALL ON FUNCTION public.is_platform_admin()
    FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.is_hospital_admin(UUID)
    FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.has_active_hospital_membership(UUID)
    FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_platform_admin()
    TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_hospital_admin(UUID)
    TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.has_active_hospital_membership(UUID)
    TO authenticated, service_role;


-- ------------------------------------------------------------
-- 5. Platform administrator assignment policies
-- ------------------------------------------------------------

DROP POLICY IF EXISTS platform_admin_assignments_select
    ON public.platform_admin_assignments;

DROP POLICY IF EXISTS platform_admin_assignments_manage
    ON public.platform_admin_assignments;

CREATE POLICY platform_admin_assignments_select
ON public.platform_admin_assignments
FOR SELECT
TO authenticated
USING (
    profile_id = (SELECT auth.uid())
    OR public.is_platform_admin()
);

CREATE POLICY platform_admin_assignments_manage
ON public.platform_admin_assignments
FOR ALL
TO authenticated
USING (public.is_platform_admin())
WITH CHECK (public.is_platform_admin());


-- ------------------------------------------------------------
-- 6. Hospital policies
-- ------------------------------------------------------------

DROP POLICY IF EXISTS hospitals_registered_by_user
    ON public.hospitals;

DROP POLICY IF EXISTS hospitals_platform_admin_manage
    ON public.hospitals;

DROP POLICY IF EXISTS hospitals_active_membership_select
    ON public.hospitals;

CREATE POLICY hospitals_registered_by_user
ON public.hospitals
FOR INSERT
TO authenticated
WITH CHECK (
    created_by = (SELECT auth.uid())
    AND status = 'pending'
);

CREATE POLICY hospitals_platform_admin_manage
ON public.hospitals
FOR ALL
TO authenticated
USING (public.is_platform_admin())
WITH CHECK (public.is_platform_admin());

CREATE POLICY hospitals_active_membership_select
ON public.hospitals
FOR SELECT
TO authenticated
USING (
    public.has_active_hospital_membership(id)
);


-- ------------------------------------------------------------
-- 7. Hospital membership policies
-- ------------------------------------------------------------

DROP POLICY IF EXISTS hospital_memberships_admin_select
    ON public.hospital_memberships;

DROP POLICY IF EXISTS hospital_memberships_self_request
    ON public.hospital_memberships;

DROP POLICY IF EXISTS hospital_memberships_admin_insert
    ON public.hospital_memberships;

DROP POLICY IF EXISTS hospital_memberships_admin_update
    ON public.hospital_memberships;

DROP POLICY IF EXISTS hospital_memberships_admin_delete
    ON public.hospital_memberships;


CREATE POLICY hospital_memberships_admin_select
ON public.hospital_memberships
FOR SELECT
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
);


CREATE POLICY hospital_memberships_self_request
ON public.hospital_memberships
FOR INSERT
TO authenticated
WITH CHECK (
    user_id = (SELECT auth.uid())
    AND membership_status = 'pending'
    AND is_primary = false
    AND approved_by IS NULL
    AND approved_at IS NULL
    AND joined_at IS NULL
    AND EXISTS (
        SELECT 1
        FROM public.roles r
        WHERE r.id = role_id
          AND r.code NOT IN (
              'hospital_admin',
              'platform_admin'
          )
    )
);


CREATE POLICY hospital_memberships_admin_insert
ON public.hospital_memberships
FOR INSERT
TO authenticated
WITH CHECK (
    (
        public.is_platform_admin()
        OR public.is_hospital_admin(hospital_id)
    )
    AND EXISTS (
        SELECT 1
        FROM public.roles r
        WHERE r.id = role_id
          AND r.code <> 'platform_admin'
    )
);


CREATE POLICY hospital_memberships_admin_update
ON public.hospital_memberships
FOR UPDATE
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
)
WITH CHECK (
    (
        public.is_platform_admin()
        OR public.is_hospital_admin(hospital_id)
    )
    AND EXISTS (
        SELECT 1
        FROM public.roles r
        WHERE r.id = role_id
          AND r.code <> 'platform_admin'
    )
);


CREATE POLICY hospital_memberships_admin_delete
ON public.hospital_memberships
FOR DELETE
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
);


-- ------------------------------------------------------------
-- 8. Department policies
-- ------------------------------------------------------------

DROP POLICY IF EXISTS departments_member_select
    ON public.departments;

DROP POLICY IF EXISTS departments_admin_insert
    ON public.departments;

DROP POLICY IF EXISTS departments_admin_update
    ON public.departments;

DROP POLICY IF EXISTS departments_admin_delete
    ON public.departments;


CREATE POLICY departments_member_select
ON public.departments
FOR SELECT
TO authenticated
USING (
    public.is_platform_admin()
    OR public.has_active_hospital_membership(hospital_id)
);


CREATE POLICY departments_admin_insert
ON public.departments
FOR INSERT
TO authenticated
WITH CHECK (
    (
        public.is_platform_admin()
        OR public.is_hospital_admin(hospital_id)
    )
    AND (
        created_by IS NULL
        OR created_by = (SELECT auth.uid())
    )
);


CREATE POLICY departments_admin_update
ON public.departments
FOR UPDATE
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
)
WITH CHECK (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
);


CREATE POLICY departments_admin_delete
ON public.departments
FOR DELETE
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
);


-- ------------------------------------------------------------
-- 9. Table privileges
-- ------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.platform_admin_assignments
    TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.departments
    TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.hospitals
    TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.hospital_memberships
    TO authenticated;

COMMIT;

-- ============================================================
-- END 016_hospital_administration.sql
-- ============================================================
