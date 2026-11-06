
BEGIN;

-- One assignment row per platform administrator.
CREATE UNIQUE INDEX IF NOT EXISTS
    uq_platform_admin_assignments_profile_id
ON public.platform_admin_assignments (profile_id);


-- Prevent normal authenticated users from writing assignments
-- directly. The controlled functions below perform the changes.
REVOKE INSERT, UPDATE, DELETE
ON TABLE public.platform_admin_assignments
FROM anon, authenticated;


CREATE OR REPLACE FUNCTION public.assign_platform_admin(
    p_profile_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor_id uuid;
    v_profile_exists boolean;
BEGIN
    v_actor_id := auth.uid();

    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Serialize all platform administrator changes.
    PERFORM pg_advisory_xact_lock(
        hashtext('afyasmart_platform_admin_assignments')
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = v_actor_id
    ) THEN
        RAISE EXCEPTION 'Platform administrator access required.';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_profile_id
    )
    INTO v_profile_exists;

    IF NOT v_profile_exists THEN
        RAISE EXCEPTION 'The selected profile does not exist.';
    END IF;

    INSERT INTO public.platform_admin_assignments (profile_id)
    VALUES (p_profile_id)
    ON CONFLICT (profile_id) DO NOTHING;

    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata
    )
    VALUES (
        v_actor_id,
        'platform_admin.assigned',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object(
            'assigned_profile_id', p_profile_id
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'profile_id', p_profile_id
    );
END;
$$;


CREATE OR REPLACE FUNCTION public.revoke_platform_admin(
    p_profile_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_actor_id uuid;
    v_admin_count integer;
BEGIN
    v_actor_id := auth.uid();

    IF v_actor_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    PERFORM pg_advisory_xact_lock(
        hashtext('afyasmart_platform_admin_assignments')
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = v_actor_id
    ) THEN
        RAISE EXCEPTION 'Platform administrator access required.';
    END IF;

    IF p_profile_id = v_actor_id THEN
        RAISE EXCEPTION
            'You cannot revoke your own platform administrator access.';
    END IF;

    SELECT COUNT(*)
    INTO v_admin_count
    FROM public.platform_admin_assignments;

    IF NOT EXISTS (
        SELECT 1
        FROM public.platform_admin_assignments
        WHERE profile_id = p_profile_id
    ) THEN
        RAISE EXCEPTION 'Platform administrator assignment not found.';
    END IF;

    IF v_admin_count <= 1 THEN
        RAISE EXCEPTION
            'The last platform administrator cannot be removed.';
    END IF;

    DELETE FROM public.platform_admin_assignments
    WHERE profile_id = p_profile_id;

    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata
    )
    VALUES (
        v_actor_id,
        'platform_admin.revoked',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object(
            'revoked_profile_id', p_profile_id
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'profile_id', p_profile_id
    );
END;
$$;


REVOKE ALL ON FUNCTION public.assign_platform_admin(uuid)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.revoke_platform_admin(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.assign_platform_admin(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.revoke_platform_admin(uuid)
TO authenticated;

COMMIT;
