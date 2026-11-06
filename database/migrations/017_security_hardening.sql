
CREATE OR REPLACE FUNCTION public.assign_platform_admin_secure(
    p_profile_id uuid,
    p_assigned_by uuid,
    p_ip_address inet DEFAULT NULL,
    p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_existing uuid;
BEGIN
    PERFORM pg_advisory_xact_lock(
        hashtextextended('afyasmart:platform_admin_assignments', 0)
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = p_assigned_by
    ) THEN
        RAISE EXCEPTION 'Platform administrator permission required'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_profile_id
        AND account_status IN ('active', 'verified')
    ) THEN
        RAISE EXCEPTION 'Target profile does not exist or is not active';
    END IF;

    SELECT profile_id
    INTO v_existing
    FROM public.platform_admin_assignments
    WHERE profile_id = p_profile_id;

    IF v_existing IS NOT NULL THEN
        RAISE EXCEPTION 'Profile is already a platform administrator';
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
        'success', true,
        'profile_id', p_profile_id
    );
END;
$$;


CREATE OR REPLACE FUNCTION public.remove_platform_admin_secure(
    p_profile_id uuid,
    p_requested_by uuid,
    p_ip_address inet DEFAULT NULL,
    p_user_agent text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_admin_count integer;
    v_deleted integer;
BEGIN
    PERFORM pg_advisory_xact_lock(
        hashtextextended('afyasmart:platform_admin_assignments', 0)
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = p_requested_by
    ) THEN
        RAISE EXCEPTION 'Platform administrator permission required'
            USING ERRCODE = '42501';
    END IF;

    IF p_profile_id = p_requested_by THEN
        RAISE EXCEPTION 'You cannot remove your own platform administrator access';
    END IF;

    SELECT COUNT(*)
    INTO v_admin_count
    FROM public.platform_admin_assignments;

    IF v_admin_count <= 1 THEN
        RAISE EXCEPTION 'The last platform administrator cannot be removed';
    END IF;

    DELETE FROM public.platform_admin_assignments
    WHERE profile_id = p_profile_id;

    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    IF v_deleted = 0 THEN
        RAISE EXCEPTION 'Platform administrator assignment was not found';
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
        'success', true,
        'profile_id', p_profile_id
    );
END;
$$;


REVOKE ALL ON FUNCTION public.assign_platform_admin_secure(
    uuid, uuid, inet, text
) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.remove_platform_admin_secure(
    uuid, uuid, inet, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.assign_platform_admin_secure(
    uuid, uuid, inet, text
) TO service_role;

GRANT EXECUTE ON FUNCTION public.remove_platform_admin_secure(
    uuid, uuid, inet, text
) TO service_role;
