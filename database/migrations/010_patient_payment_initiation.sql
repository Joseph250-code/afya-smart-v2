
INSERT INTO public.permissions (
    code,
    name,
    description
)
VALUES (
    'payments.initiate',
    'Initiate payments',
    'Allow patients to initiate payment for their own services'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (
    role_id,
    permission_id
)
SELECT
    r.id,
    p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'patient'
  AND p.code = 'payments.initiate'
ON CONFLICT (role_id, permission_id) DO NOTHING;
