
WITH assignments(role_code, permission_code) AS (
    VALUES
    ('hospital_admin', 'hospitals.view'),
    ('hospital_admin', 'memberships.manage'),
    ('hospital_admin', 'memberships.view'),
    ('hospital_admin', 'staff.approve'),
    ('hospital_admin', 'staff.manage'),
    ('hospital_admin', 'staff.view'),
    ('hospital_admin', 'patients.manage'),
    ('hospital_admin', 'patients.view'),
    ('hospital_admin', 'appointments.manage'),
    ('hospital_admin', 'appointments.view'),
    ('hospital_admin', 'payments.manage'),
    ('hospital_admin', 'payments.view'),
    ('hospital_admin', 'pharmacy.manage'),
    ('hospital_admin', 'laboratory.manage'),
    ('hospital_admin', 'reports.view'),
    ('hospital_admin', 'audit_logs.view'),

    ('doctor', 'patients.view'),
    ('doctor', 'appointments.manage'),
    ('doctor', 'appointments.view'),
    ('doctor', 'medical_records.create'),
    ('doctor', 'medical_records.update'),
    ('doctor', 'medical_records.view'),
    ('doctor', 'prescriptions.create'),
    ('doctor', 'prescriptions.view'),
    ('doctor', 'profiles.view'),

    ('nurse', 'patients.view'),
    ('nurse', 'appointments.view'),
    ('nurse', 'medical_records.create'),
    ('nurse', 'medical_records.view'),
    ('nurse', 'profiles.view'),

    ('receptionist', 'patients.manage'),
    ('receptionist', 'patients.view'),
    ('receptionist', 'appointments.manage'),
    ('receptionist', 'appointments.view'),
    ('receptionist', 'payments.manage'),
    ('receptionist', 'payments.view'),
    ('receptionist', 'profiles.view'),
    ('receptionist', 'staff.view'),

    ('pharmacist', 'patients.view'),
    ('pharmacist', 'prescriptions.view'),
    ('pharmacist', 'prescriptions.dispense'),
    ('pharmacist', 'pharmacy.manage'),
    ('pharmacist', 'profiles.view'),

    ('lab_technician', 'patients.view'),
    ('lab_technician', 'laboratory.manage'),
    ('lab_technician', 'medical_records.view'),
    ('lab_technician', 'profiles.view')
)
INSERT INTO public.role_permissions (
    role_id,
    permission_id
)
SELECT
    r.id,
    p.id
FROM assignments a
JOIN public.roles r
    ON r.code = a.role_code
JOIN public.permissions p
    ON p.code = a.permission_code
WHERE r.role_scope = 'hospital'
ON CONFLICT (role_id, permission_id)
DO NOTHING;
