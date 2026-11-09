# Afya Smart V2 - Final handoff status

## Important status

This archive is a reviewed development/testing build, not a verified production release. The Python backend source compiles successfully. Live Supabase, Render, M-Pesa, email/SMS/push delivery, and browser-based role workflows have not been tested in this environment.

Do not treat a feature as production-ready solely because its route, service, page, or migration exists.

## Included notification implementation

- `backend/routes/notification_routes.py`
- `backend/services/notification_service.py`
- `database/sql/021_notifications_and_reminders.sql`

The source includes notification retrieval, unread handling, read/delete operations, preferences, device registration, reminder records/events, and appointment-change notification creation. Scheduled reminder dispatch and external SMS/email/push providers still require operational integration and testing.

## Included additional SQL files

- `database/sql/021_notifications_and_reminders.sql`
- `database/sql/022_financial_access_hardening.sql`
- `database/sql/023_allow_overlapping_pending_appointments.sql`
- `database/sql/024_registration_and_hospital_setup.sql`

Before applying, compare these with the migration history in the target Supabase project and take a database backup. Do not rerun bootstrap or migration scripts blindly. Review SQL against the live schema before production use.

## Known incomplete or unverified requirements

1. Hospital administration: `backend/routes/admin_routes.py` currently exposes dashboard, staff, staff status, and audit-log endpoints. The frontend administration module requests additional `/api/admin/staff-applications`, `/api/admin/departments`, and `/api/admin/roles` endpoints. Those exact admin endpoints are not all present in this route file. Department functionality exists under hospital routes and needs frontend reconciliation. Role/permission management requires completion and end-to-end authorization tests.
2. Pharmacy: stock, batch, movement and dispensing structures/services exist. No safe, schema-verified, idempotent demonstration inventory seed is included. Do not insert invented inventory into a live hospital as real stock.
3. Prescriptions: backend prescription and pharmacy modules exist, but the full doctor-to-pharmacy-to-patient workflow needs integration tests across hospital context and RLS.
4. Laboratory: core laboratory routes/service/migration exist; assignment, doctor/patient visibility, admin management, and sample data need end-to-end verification.
5. Appointments: request/review functionality exists, but alternative-time acceptance, availability/blocked periods, audit completeness and overlap behavior need further implementation/verification.
6. Billing: backend billing/payment functionality and financial hardening migration exist. Patient and hospital-admin dashboards, hospital isolation, failed/pending payment handling, and verified callback settlement must be tested against Supabase.
7. Registration: account/profile/membership workflows and migration files exist, but new patient and staff signup must be tested with Supabase Auth email confirmation, redirect URLs, RLS and real fresh accounts. Patient hospital linking and emergency-contact workflow must be verified.
8. Notification delivery: in-app persistence is implemented in source; scheduled workers and external provider delivery are not included as a complete operational system.
9. Several frontend modules request endpoints outside the implemented route set. The complete frontend API inventory still needs reconciliation; pages must not be assumed functional until tested.

## Verification performed

- Python backend source compilation: passed (`python -m compileall -q backend`).
- ZIP integrity: verified when packaging this handoff.
- Automated Flask tests: not run in this environment.
- Frontend production build: not run; dependencies were not installed.
- SQL execution against Supabase: not performed.
- Live Render deployment: not performed.

## Required pre-production acceptance tests

- Create a genuinely new patient account without demo seed data; confirm email; sign in; request hospital registration; submit three emergency contacts; verify exactly one hospital-specific patient record after approval.
- Create a genuinely new staff account; submit hospital/role application; approve/reject as hospital administrator; verify role permissions and selected-hospital isolation.
- Test two hospitals and a user with memberships in both; ensure all list/detail/update endpoints remain scoped to the selected hospital.
- Verify patients can only read their own clinical and financial records by attempting access with another patient's IDs.
- Verify hospital administrators can access only their own hospital's financial and operational records; non-financial staff cannot access hospital-wide billing.
- Verify failed/pending payments never change amount paid or outstanding balance; only verified successful callbacks settle invoices.
- Verify appointment alternative proposals require patient acceptance and confirmed appointments cannot overlap.
- Verify prescriptions reach the correct hospital pharmacy, dispensing decrements the correct batch, and stock cannot go negative.
- Verify lab requests/results are linked to the correct hospital, patient, requesting doctor and assigned technician; unreleased results are not exposed to patients.
- Verify notification ownership and read/delete actions; separately test scheduled reminder dispatch and external provider delivery once configured.

## Data safety

No migration or seed in this handoff should be treated as permission to overwrite existing patients, profiles, memberships, invoices, payments, prescriptions, laboratory records, or pharmacy stock. Back up first and test on a staging Supabase project.
