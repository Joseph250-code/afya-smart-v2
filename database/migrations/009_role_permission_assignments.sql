
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT
    r.id,
    p.id
FROM (
    VALUES
        ('platform_admin', 'platform.manage'),
        ('platform_admin', 'hospitals.manage'),
        ('platform_admin', 'hospitals.view'),
        ('platform_admin', 'audit_logs.view'),
        ('platform_admin', 'memberships.manage'),
        ('platform_admin', 'memberships.view'),
        ('platform_admin', 'staff.manage'),
        ('platform_admin', 'staff.view'),
        ('platform_admin', 'staff.approve'),
        ('platform_admin', 'reports.view'),

        ('hospital_admin', 'hospitals.view'),
        ('hospital_admin', 'hospitals.manage'),
        ('hospital_admin', 'memberships.manage'),
        ('hospital_admin', 'memberships.view'),
        ('hospital_admin', 'staff.manage'),
        ('hospital_admin', 'staff.view'),
        ('hospital_admin', 'staff.approve'),
        ('hospital_admin', 'patients.manage'),
        ('hospital_admin', 'patients.view'),
        ('hospital_admin', 'appointments.manage'),
        ('hospital_admin', 'appointments.view'),
        ('hospital_admin', 'medical_records.create'),
        ('hospital_admin', 'medical_records.update'),
        ('hospital_admin', 'medical_records.view'),
        ('hospital_admin', 'prescriptions.create'),
        ('hospital_admin', 'prescriptions.view'),
        ('hospital_admin', 'prescriptions.dispense'),
        ('hospital_admin', 'pharmacy.manage'),
        ('hospital_admin', 'pharmacy.stock.manage'),
        ('hospital_admin', 'pharmacy.view'),
        ('hospital_admin', 'laboratory.manage'),
        ('hospital_admin', 'payments.manage'),
        ('hospital_admin', 'payments.view'),
        ('hospital_admin', 'reports.view'),
        ('hospital_admin', 'audit_logs.view'),
        ('hospital_admin', 'profiles.view'),

        ('doctor', 'patients.view'),
        ('doctor', 'appointments.view'),
        ('doctor', 'appointments.manage'),
        ('doctor', 'medical_records.create'),
        ('doctor', 'medical_records.update'),
        ('doctor', 'medical_records.view'),
        ('doctor', 'prescriptions.create'),
        ('doctor', 'prescriptions.view'),
        ('doctor', 'reports.view'),

        ('nurse', 'patients.view'),
        ('nurse', 'appointments.view'),
        ('nurse', 'medical_records.create'),
        ('nurse', 'medical_records.update'),
        ('nurse', 'medical_records.view'),
        ('nurse', 'reports.view'),

        ('receptionist', 'patients.manage'),
        ('receptionist', 'patients.view'),
        ('receptionist', 'appointments.manage'),
        ('receptionist', 'appointments.view'),
        ('receptionist', 'payments.manage'),
        ('receptionist', 'payments.view'),
        ('receptionist', 'profiles.view'),
        ('receptionist', 'staff.view'),
        ('receptionist', 'memberships.view'),

        ('pharmacist', 'patients.view'),
        ('pharmacist', 'prescriptions.view'),
        ('pharmacist', 'prescriptions.dispense'),
        ('pharmacist', 'pharmacy.manage'),
        ('pharmacist', 'pharmacy.stock.manage'),
        ('pharmacist', 'pharmacy.view'),
        ('pharmacist', 'payments.view'),

        ('lab_technician', 'patients.view'),
        ('lab_technician', 'appointments.view'),
        ('lab_technician', 'laboratory.manage'),
        ('lab_technician', 'medical_records.view'),
        ('lab_technician', 'reports.view'),

        ('patient', 'appointments.view'),
        ('patient', 'medical_records.view'),
        ('patient', 'prescriptions.view'),
        ('patient', 'payments.view'),
        ('patient', 'profiles.update')
) AS assignments(role_code, permission_code)
JOIN public.roles r
    ON r.code = assignments.role_code
JOIN public.permissions p
    ON p.code = assignments.permission_code
ON CONFLICT (role_id, permission_id) DO NOTHING;
