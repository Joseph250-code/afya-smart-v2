
BEGIN;

-- =========================================================
-- 1. Hospital-specific permission override markers
-- A marker means that the hospital has customized this role.
-- =========================================================

CREATE TABLE IF NOT EXISTS public.hospital_role_permission_overrides (
    hospital_id UUID NOT NULL,
    role_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT hospital_role_permission_overrides_pkey
        PRIMARY KEY (hospital_id, role_id),

    CONSTRAINT hospital_role_permission_overrides_hospital_fk
        FOREIGN KEY (hospital_id)
        REFERENCES public.hospitals(id)
        ON DELETE CASCADE,

    CONSTRAINT hospital_role_permission_overrides_role_fk
        FOREIGN KEY (role_id)
        REFERENCES public.roles(id)
        ON DELETE CASCADE
);


-- =========================================================
-- 2. Hospital-specific permission assignments
-- =========================================================

CREATE TABLE IF NOT EXISTS public.hospital_role_permissions (
    hospital_id UUID NOT NULL,
    role_id UUID NOT NULL,
    permission_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT hospital_role_permissions_pkey
        PRIMARY KEY (hospital_id, role_id, permission_id),

    CONSTRAINT hospital_role_permissions_override_fk
        FOREIGN KEY (hospital_id, role_id)
        REFERENCES public.hospital_role_permission_overrides(
            hospital_id,
            role_id
        )
        ON DELETE CASCADE,

    CONSTRAINT hospital_role_permissions_permission_fk
        FOREIGN KEY (permission_id)
        REFERENCES public.permissions(id)
        ON DELETE CASCADE
);


-- =========================================================
-- 3. Ensure only hospital-scoped roles can be customized
-- =========================================================

CREATE OR REPLACE FUNCTION public.validate_hospital_permission_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role_scope TEXT;
BEGIN
    SELECT role_scope
    INTO v_role_scope
    FROM public.roles
    WHERE id = NEW.role_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Role does not exist';
    END IF;

    IF v_role_scope <> 'hospital' THEN
        RAISE EXCEPTION
            'Only hospital-scoped roles can have hospital permission overrides';
    END IF;

    RETURN NEW;
END;
$$;


DROP TRIGGER IF EXISTS validate_hospital_permission_override_role
ON public.hospital_role_permission_overrides;

CREATE TRIGGER validate_hospital_permission_override_role
BEFORE INSERT OR UPDATE OF role_id
ON public.hospital_role_permission_overrides
FOR EACH ROW
EXECUTE FUNCTION public.validate_hospital_permission_role();


DROP TRIGGER IF EXISTS validate_hospital_role_permission_role
ON public.hospital_role_permissions;

CREATE TRIGGER validate_hospital_role_permission_role
BEFORE INSERT OR UPDATE OF role_id
ON public.hospital_role_permissions
FOR EACH ROW
EXECUTE FUNCTION public.validate_hospital_permission_role();


-- =========================================================
-- 4. Enable Row Level Security
-- =========================================================

ALTER TABLE public.hospital_role_permission_overrides
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.hospital_role_permissions
ENABLE ROW LEVEL SECURITY;


-- =========================================================
-- 5. Remove previous policies if this migration is rerun
-- =========================================================

DROP POLICY IF EXISTS hospital_role_overrides_admin_access
ON public.hospital_role_permission_overrides;

DROP POLICY IF EXISTS hospital_role_permissions_admin_access
ON public.hospital_role_permissions;


-- =========================================================
-- 6. Only platform administrators and the relevant
-- hospital administrators can manage these configurations
-- =========================================================

CREATE POLICY hospital_role_overrides_admin_access
ON public.hospital_role_permission_overrides
FOR ALL
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
)
WITH CHECK (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
);


CREATE POLICY hospital_role_permissions_admin_access
ON public.hospital_role_permissions
FOR ALL
TO authenticated
USING (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
)
WITH CHECK (
    public.is_platform_admin()
    OR public.is_hospital_admin(hospital_id)
);


-- =========================================================
-- 7. Table privileges
-- RLS still controls which rows authenticated users can access.
-- =========================================================

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.hospital_role_permission_overrides
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.hospital_role_permissions
TO authenticated;

GRANT ALL
ON public.hospital_role_permission_overrides
TO service_role;

GRANT ALL
ON public.hospital_role_permissions
TO service_role;

COMMIT;
