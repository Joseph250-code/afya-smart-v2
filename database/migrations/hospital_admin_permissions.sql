
BEGIN;

INSERT INTO public.permissions (code, name, description)
VALUES
    (
        'hospital.settings.manage',
        'Manage hospital settings',
        'Update the settings and basic details of an assigned hospital.'
    ),
    (
        'hospital.staff.manage',
        'Manage hospital staff',
        'Review, approve, reject and remove hospital staff memberships.'
    ),
    (
        'hospital.departments.manage',
        'Manage hospital departments',
        'Create, update and delete departments within an assigned hospital.'
    )
ON CONFLICT (code) DO NOTHING;

COMMIT;
