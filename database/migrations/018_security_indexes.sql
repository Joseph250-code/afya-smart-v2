
-- ============================================================
-- 018_security_indexes.sql
-- Afya Smart V2
-- Security and query performance indexes
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Hospital membership indexes
-- ------------------------------------------------------------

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


-- ------------------------------------------------------------
-- 2. Role permission indexes
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_role_permissions_role_permission
ON public.role_permissions (
    role_id,
    permission_id
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id
ON public.role_permissions (
    permission_id
);


-- ------------------------------------------------------------
-- 3. Platform administrator indexes
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_platform_admin_assignments_profile
ON public.platform_admin_assignments (
    profile_id
);


-- ------------------------------------------------------------
-- 4. Hospital status index
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_hospitals_status
ON public.hospitals (
    status
);


-- ------------------------------------------------------------
-- 5. Audit log indexes
-- ------------------------------------------------------------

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

-- ============================================================
-- END 018_security_indexes.sql
-- ============================================================
