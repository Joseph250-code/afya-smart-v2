# Afya Smart V2 review and deployment notes

## Updated in this package

- Implemented the previously empty backend notification route and service.
- Registered the notification blueprint at `/api/notifications`.
- Added notification preferences, device registration, user-scoped notification reads, and medication-reminder event endpoints.
- Added appointment insert/status-change database notifications.
- Added database migration `021_notifications_and_reminders.sql`.
- Added database migration `022_financial_access_hardening.sql` to remove default hospital-wide financial visibility from receptionist and pharmacist roles while retaining hospital-admin and explicitly assigned finance access.
- Added database migration `023_allow_overlapping_pending_appointments.sql` so pending appointment requests do not reserve doctor time; confirmed appointments still cannot overlap.
- Added database migration `024_registration_and_hospital_setup.sql` for patient-to-hospital registration requests, staff applications/profiles and hospital-specific service-fee configuration. No fictional hospital fees are inserted.
- Fixed duplicate API prefix registration for billing, payment and pharmacy blueprints.
- Registered notification routes and added the Render readiness endpoint.
- Delayed appointment invoice creation until an appointment is confirmed. Invoice creation is guarded against duplicate invoice items and the approval is reverted if invoice creation fails.
- Restricted appointment confirmation/decline to the assigned doctor or hospital administrator.
- Emergency appointment type is rejected from the routine booking flow with directions to seek immediate emergency care.
- Fixed the staff registration backend to create a pending hospital membership and staff application instead of creating only an unlinked Auth profile.
- Fixed logout to call the Supabase client method with its supported signature.

## Required SQL migration order

After verifying which migrations have already been applied, run the new files in this order:

1. `database/sql/021_notifications_and_reminders.sql`
2. `database/sql/022_financial_access_hardening.sql`
3. `database/sql/023_allow_overlapping_pending_appointments.sql`
4. `database/sql/024_registration_and_hospital_setup.sql`

Do not rerun earlier bootstrap or seed scripts blindly. Back up the database first.

## New account behaviour

- Public patient registration creates a general Afya Smart Auth account and `profiles` row. It intentionally does **not** create a hospital patient row. The patient then signs in, chooses a hospital, submits exactly three emergency contacts, and waits for hospital approval. Migration 024 supplies the registration-request table; approval creates the hospital-specific patient record.
- Staff registration creates an Auth account/profile, a pending membership for the selected active hospital and a pending staff application. Migration 024 supplies the application/profile tables. The account receives no active hospital permissions until approved.
- Email confirmation must be configured in Supabase Auth, and the Supabase Site URL plus allowed redirect URLs must point to the deployed frontend.

## Important limitations requiring further work or live verification

- The new notification module persists in-app notifications and reminder events. It does not by itself deliver SMS, email or push notifications. A scheduled worker and provider credentials are still required for outbound delivery and scheduled medication reminders.
- Replaced the empty report route/service placeholders with hospital-scoped operational overview, appointment, laboratory, pharmacy stock/low-stock and financial summary endpoints. The wider frontend report catalogue (patient clinical timelines, department performance, insurance, staff activity, PDF exports and other advanced reports) is not fully implemented yet.
- Doctor availability calendars/blocked periods and patient acceptance of a proposed alternative appointment time still need implementation. Hospital-specific service fees must be configured by each hospital before an approved appointment can generate an invoice; no arbitrary default price is inserted.
- Frontend API integration across every module has not been fully reconciled. In particular, payment-service compatibility endpoints and some optional modules require additional work.
- The project has not been tested against the user's live Supabase project or deployed on Render. SQL migrations must be applied and role-based workflows tested with separate accounts before production use.

## Validation performed

Python source compilation and ZIP integrity checks are performed when packaging. A live Supabase integration test, M-Pesa callback test, and frontend production build are not claimed unless run successfully in the target environment.
