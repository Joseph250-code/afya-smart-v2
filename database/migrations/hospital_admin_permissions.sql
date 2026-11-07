BEGIN;

INSERT INTO public.permissions (code, name, description)
VALUES
    ('hospital.settings.manage', 'Manage hospital settings',
     'Update settings and basic details of an assigned hospital.'),
    ('hospital.staff.manage', 'Manage hospital staff',
     'Review, approve, reject and remove hospital staff memberships.'),
    ('hospital.departments.manage', 'Manage hospital departments',
     'Create, update and delete departments within an assigned hospital.')
ON CONFLICT (code) DO NOTHING;

WITH admin_role AS (
    SELECT id FROM public.roles
    WHERE code = 'hospital_admin' AND role_scope = 'hospital'
),
required_permissions AS (
    SELECT id FROM public.permissions
    WHERE code IN (
        'hospitals.view',
        'staff.manage',
        'audit_logs.view',
        'hospital.settings.manage',
        'hospital.staff.manage',
        'hospital.departments.manage'
    )
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT admin_role.id, required_permissions.id
FROM admin_role
CROSS JOIN required_permissions
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
