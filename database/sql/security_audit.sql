
-- ============================================================
-- AFYA SMART V2
-- DATABASE SECURITY AUDIT
-- File: backend/database/sql/security_audit.sql
--
-- PURPOSE:
-- Inspect database security structures before applying
-- additional security migrations.
--
-- IMPORTANT:
-- READ-ONLY SCRIPT.
-- Does not create, update, or delete database objects.
--
-- Run using Supabase SQL Editor.
-- ============================================================


-- ============================================================
-- 1. CHECK SECURITY-RELATED TABLES
-- ============================================================

SELECT
    table_schema,
    table_name
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN (
    'profiles',
    'hospitals',
    'hospital_memberships',
    'roles',
    'permissions',
    'role_permissions',
    'platform_admin_assignments',
    'audit_logs',
    'departments'
)
ORDER BY table_name;


-- ============================================================
-- 2. INSPECT TABLE COLUMNS
-- ============================================================

SELECT
    table_name,
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
AND table_name IN (
    'profiles',
    'hospitals',
    'hospital_memberships',
    'roles',
    'permissions',
    'role_permissions',
    'platform_admin_assignments',
    'audit_logs',
    'departments'
)
ORDER BY
    table_name,
    ordinal_position;


-- ============================================================
-- 3. CHECK ROW LEVEL SECURITY STATUS
-- ============================================================

-- Check whether RLS is enabled.

SELECT
    schemaname,
    tablename,
    rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;


-- Check whether RLS is forced.

SELECT
    n.nspname AS schema_name,
    c.relname AS table_name,
    c.relforcerowsecurity AS force_row_level_security
FROM pg_class AS c
JOIN pg_namespace AS n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
AND c.relkind IN ('r', 'p')
ORDER BY c.relname;


-- ============================================================
-- 4. LIST EXISTING RLS POLICIES
-- ============================================================

SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY
    tablename,
    policyname;


-- ============================================================
-- 5. INSPECT TABLE-LEVEL PRIVILEGES
-- ============================================================

SELECT
    grantee,
    table_schema,
    table_name,
    privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
AND table_name IN (
    'profiles',
    'hospitals',
    'hospital_memberships',
    'roles',
    'permissions',
    'role_permissions',
    'platform_admin_assignments',
    'audit_logs',
    'departments'
)
ORDER BY
    table_name,
    grantee,
    privilege_type;


-- ============================================================
-- 6. INSPECT FOREIGN-KEY RELATIONSHIPS
-- ============================================================

SELECT
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS referenced_table,
    ccu.column_name AS referenced_column,
    tc.constraint_name
FROM information_schema.table_constraints AS tc

JOIN information_schema.key_column_usage AS kcu
    ON tc.constraint_name = kcu.constraint_name
    AND tc.constraint_schema = kcu.constraint_schema

JOIN information_schema.constraint_column_usage AS ccu
    ON ccu.constraint_name = tc.constraint_name
    AND ccu.constraint_schema = tc.constraint_schema

WHERE tc.constraint_type = 'FOREIGN KEY'
AND tc.table_schema = 'public'
AND tc.table_name IN (
    'hospital_memberships',
    'role_permissions',
    'platform_admin_assignments',
    'audit_logs',
    'departments'
)

ORDER BY
    tc.table_name,
    kcu.column_name;


-- ============================================================
-- 7. INSPECT SECURITY-RELATED INDEXES
-- ============================================================

SELECT
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
AND tablename IN (
    'hospital_memberships',
    'role_permissions',
    'platform_admin_assignments',
    'audit_logs',
    'hospitals'
)
ORDER BY
    tablename,
    indexname;


-- ============================================================
-- 8. INSPECT PLATFORM ADMINISTRATOR ASSIGNMENTS
--
-- Only displays profile IDs.
-- Does not expose personal profile information.
-- ============================================================

SELECT
    profile_id
FROM public.platform_admin_assignments
ORDER BY profile_id;


-- ============================================================
-- 9. INSPECT ROLE-PERMISSION MAPPINGS
-- ============================================================

SELECT
    r.code AS role_code,
    p.code AS permission_code
FROM public.role_permissions AS rp

JOIN public.roles AS r
    ON r.id = rp.role_id

JOIN public.permissions AS p
    ON p.id = rp.permission_id

ORDER BY
    r.code,
    p.code;


-- ============================================================
-- 10. INSPECT DATABASE CONSTRAINTS
-- ============================================================

SELECT
    tc.table_name,
    tc.constraint_name,
    tc.constraint_type,
    cc.check_clause
FROM information_schema.table_constraints AS tc

LEFT JOIN information_schema.check_constraints AS cc
    ON tc.constraint_name = cc.constraint_name
    AND tc.constraint_schema = cc.constraint_schema

WHERE tc.table_schema = 'public'
AND tc.table_name IN (
    'profiles',
    'hospitals',
    'hospital_memberships',
    'roles',
    'permissions',
    'role_permissions',
    'platform_admin_assignments',
    'audit_logs',
    'departments'
)

ORDER BY
    tc.table_name,
    tc.constraint_type,
    tc.constraint_name;


-- ============================================================
-- END OF AFYA SMART V2 SECURITY AUDIT
-- ============================================================
