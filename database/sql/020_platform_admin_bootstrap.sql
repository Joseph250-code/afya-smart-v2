
BEGIN;

CREATE OR REPLACE FUNCTION public.bootstrap_first_platform_admin(
    p_profile_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_admin_count integer;
BEGIN
    -- Only the Supabase service-role API may execute this function.
    IF auth.role() IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Service role authorization required'
            USING ERRCODE = '42501';
    END IF;

    -- Prevent concurrent bootstrap operations.
    PERFORM pg_advisory_xact_lock(
        hashtextextended('afyasmart:first_platform_admin_bootstrap', 0)
    );

    SELECT COUNT(*)
    INTO v_admin_count
    FROM public.platform_admin_assignments;

    -- This operation is strictly for the first administrator.
    IF v_admin_count <> 0 THEN
        RAISE EXCEPTION 'Platform administrator bootstrap is already completed';
    END IF;

    -- Require an existing, active profile.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = p_profile_id
          AND account_status IN ('active', 'verified')
    ) THEN
        RAISE EXCEPTION 'Target profile does not exist or is not active';
    END IF;

    -- Create the initial administrator assignment.
    INSERT INTO public.platform_admin_assignments (
        profile_id,
        assigned_by
    )
    VALUES (
        p_profile_id,
        NULL
    );

    -- Record the bootstrap as a system operation.
    INSERT INTO public.audit_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        metadata
    )
    VALUES (
        NULL,
        'platform_admin.bootstrap',
        'platform_admin_assignment',
        p_profile_id,
        jsonb_build_object(
            'method', 'restricted_backend_bootstrap',
            'assigned_profile_id', p_profile_id
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'profile_id', p_profile_id,
        'message', 'Initial platform administrator created'
    );
END;
$function$;

-- Keep the function inaccessible to public and normal authenticated users.
REVOKE ALL ON FUNCTION
    public.bootstrap_first_platform_admin(uuid)
FROM PUBLIC, anon, authenticated;

-- Only the Supabase service role may execute it.
GRANT EXECUTE ON FUNCTION
    public.bootstrap_first_platform_admin(uuid)
TO service_role;

COMMIT;
