
-- ============================================================
-- 017_security_hardening.sql
-- Afya Smart V2
-- Secure platform administrator assignment management
-- ============================================================

BEGIN;


-- ------------------------------------------------------------
-- 1. Secure platform administrator assignment
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.assign_platform_admin_secure(
    p_profile_id UUID,
    p_assigned_by UUID,
    p_ip_address INET DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF p_profile_id IS NULL OR p_assigned_by IS NULL THEN
        RAISE EXCEPTION
            'Target profile and assigning administrator are required';
    END IF;

    -- Serialize platform administrator changes.
    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            'afyasmart:platform_admin_assignments',
            0
        )
    );

    -- The assigning profile must already be a platform administrator.
    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = p_assigned_by
    ) THEN
        RAISE EXCEPTION
            'Platform administrator permission required'
            USING ERRCODE = '42501';
    END IF;

    -- Target profile must exist and be active.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_profile_id
          AND account_status IN ('active', 'verified')
    ) THEN
        RAISE EXCEPTION
            'Target profile does not exist or is not active';
    END IF;

    -- Do not create duplicate assignments.
    IF EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = p_profile_id
    ) THEN
        RAISE EXCEPTION
            'Profile is already a platform administrator';
    END IF;

    INSERT INTO public.platform_admin_assignments (
        profile_id,
        assigned_by
    )
    VALUES (
        p_profile_id,
        p_assigned_by
    );

    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata,
        ip_address,
        user_agent
    )
    VALUES (
        p_assigned_by,
        'platform_admin.assigned',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object(
            'assigned_profile_id', p_profile_id,
            'assigned_by', p_assigned_by
        ),
        p_ip_address,
        p_user_agent
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'profile_id', p_profile_id
    );
END;
$$;


-- ------------------------------------------------------------
-- 2. Secure platform administrator removal
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.remove_platform_admin_secure(
    p_profile_id UUID,
    p_requested_by UUID,
    p_ip_address INET DEFAULT NULL,
    p_user_agent TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_admin_count INTEGER;
    v_deleted INTEGER;
BEGIN
    IF p_profile_id IS NULL OR p_requested_by IS NULL THEN
        RAISE EXCEPTION
            'Target profile and requesting administrator are required';
    END IF;

    -- Serialize assignment changes to protect the final administrator.
    PERFORM pg_advisory_xact_lock(
        hashtextextended(
            'afyasmart:platform_admin_assignments',
            0
        )
    );

    -- The requesting profile must already be a platform administrator.
    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = p_requested_by
    ) THEN
        RAISE EXCEPTION
            'Platform administrator permission required'
            USING ERRCODE = '42501';
    END IF;

    IF p_profile_id = p_requested_by THEN
        RAISE EXCEPTION
            'You cannot remove your own platform administrator access';
    END IF;

    SELECT COUNT(*)
    INTO v_admin_count
    FROM public.platform_admin_assignments;

    IF v_admin_count <= 1 THEN
        RAISE EXCEPTION
            'The last platform administrator cannot be removed';
    END IF;

    DELETE FROM public.platform_admin_assignments
    WHERE profile_id = p_profile_id;

    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    IF v_deleted = 0 THEN
        RAISE EXCEPTION
            'Platform administrator assignment was not found';
    END IF;

    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata,
        ip_address,
        user_agent
    )
    VALUES (
        p_requested_by,
        'platform_admin.removed',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object(
            'removed_profile_id', p_profile_id,
            'removed_by', p_requested_by
        ),
        p_ip_address,
        p_user_agent
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'profile_id', p_profile_id
    );
END;
$$;


-- ------------------------------------------------------------
-- 3. Restrict execution to the trusted backend
-- ------------------------------------------------------------

REVOKE ALL ON FUNCTION public.assign_platform_admin_secure(
    UUID, UUID, INET, TEXT
) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.remove_platform_admin_secure(
    UUID, UUID, INET, TEXT
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.assign_platform_admin_secure(
    UUID, UUID, INET, TEXT
) TO service_role;

GRANT EXECUTE ON FUNCTION public.remove_platform_admin_secure(
    UUID, UUID, INET, TEXT
) TO service_role;

COMMIT;

-- ============================================================
-- END 017_security_hardening.sql
-- ============================================================
