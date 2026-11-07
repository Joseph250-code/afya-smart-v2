BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_admin_assignments_profile_id
ON public.platform_admin_assignments(profile_id);

CREATE OR REPLACE FUNCTION public.assign_platform_admin(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_actor uuid := auth.uid();
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended('afyasmart:platform_admin_assignments', 0)
    );

    IF NOT EXISTS (
        SELECT 1 FROM public.platform_admin_assignments
        WHERE profile_id = v_actor
    ) THEN
        RAISE EXCEPTION 'Platform administrator permission required'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = p_profile_id
          AND account_status IN ('active', 'verified')
    ) THEN
        RAISE EXCEPTION 'Target profile does not exist or is not active';
    END IF;

    INSERT INTO public.platform_admin_assignments(profile_id, assigned_by)
    VALUES (p_profile_id, v_actor)
    ON CONFLICT (profile_id) DO NOTHING;

    INSERT INTO public.audit_logs(
        actor_id, action, entity_type, entity_id, metadata
    )
    VALUES (
        v_actor,
        'platform_admin.assigned',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object('assigned_profile_id', p_profile_id)
    );

    RETURN jsonb_build_object('success', true, 'profile_id', p_profile_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_platform_admin(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
    v_actor uuid := auth.uid();
    v_admin_count integer;
    v_deleted integer;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtextextended('afyasmart:platform_admin_assignments', 0)
    );

    IF NOT EXISTS (
        SELECT 1 FROM public.platform_admin_assignments
        WHERE profile_id = v_actor
    ) THEN
        RAISE EXCEPTION 'Platform administrator permission required'
            USING ERRCODE = '42501';
    END IF;

    IF p_profile_id = v_actor THEN
        RAISE EXCEPTION 'You cannot revoke your own platform administrator access';
    END IF;

    SELECT COUNT(*) INTO v_admin_count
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

    INSERT INTO public.audit_logs(
        actor_id, action, entity_type, entity_id, metadata
    )
    VALUES (
        v_actor,
        'platform_admin.revoked',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object('revoked_profile_id', p_profile_id)
    );

    RETURN jsonb_build_object('success', true, 'profile_id', p_profile_id);
END;
$$;

REVOKE ALL ON FUNCTION public.assign_platform_admin(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_platform_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_platform_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_platform_admin(uuid) TO authenticated;

COMMIT;
