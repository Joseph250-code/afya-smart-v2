BEGIN;

CREATE INDEX IF NOT EXISTS idx_hospital_memberships_user_hospital_status
ON public.hospital_memberships (
    user_id,
    hospital_id,
    membership_status
);

CREATE INDEX IF NOT EXISTS idx_hospital_memberships_role_id
ON public.hospital_memberships (
    role_id
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role_permission
ON public.role_permissions (
    role_id,
    permission_id
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
ON public.role_permissions (
    permission_id
);

CREATE INDEX IF NOT EXISTS idx_platform_admin_assignments_profile
ON public.platform_admin_assignments (
    profile_id
);

CREATE INDEX IF NOT EXISTS idx_hospitals_status
ON public.hospitals (
    status
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_hospital_created
ON public.audit_logs (
    hospital_id,
    created_at DESC
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
ON public.audit_logs (
    actor_id,
    created_at DESC
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
ON public.audit_logs (
    entity_type,
    entity_id
);

COMMIT;
