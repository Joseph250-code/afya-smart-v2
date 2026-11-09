# Afya Smart V2 deployment

## Backend on Render

Use the repository root as the Render service root directory.

- Runtime: Python
- Build: `pip install -r requirements.txt`
- Start: `gunicorn wsgi:app --bind 0.0.0.0:$PORT --workers 2 --timeout 120`
- Health check: `/health/ready`

Required environment variables:

- `FLASK_SECRET_KEY`: long random secret
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`: backend only, never expose to Vite
- `FRONTEND_URL`: exact deployed frontend origin

For M-Pesa sandbox, set `MPESA_ENVIRONMENT=sandbox` and add the Safaricom sandbox credentials and callback URL required by the payment module. Switch to production only after production Daraja credentials, callback verification, reconciliation and live payment testing are complete.

## Frontend on Render

- Runtime: Static Site
- Root directory: `frontend`
- Build: `npm install && npm run build`
- Publish directory: `dist`

Required frontend variables:

- `VITE_API_URL`: deployed backend base URL, without a trailing slash
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Never put `SUPABASE_SERVICE_ROLE_KEY` in a `VITE_` variable or frontend `.env`.

## Supabase

1. Back up the project before applying migrations.
2. Apply database migrations in numeric order, checking which have already been applied.
3. Apply `database/migrations/hospital_admin_permissions.sql`.
4. Apply `database/sql/019_platform_admin_atomic.sql` only after checking the assignment table and existing duplicate rows.
5. Apply `database/sql/020_platform_admin_bootstrap.sql` only after verifying the intended platform administrator profile UUID.
6. Back up the database, then apply `database/sql/021_appointment_review_notifications.sql`. This migration adds doctor-reviewed appointment proposals, notifications, laboratory result release, medicine-to-prescription links, hospital-specific role permission overrides, and baseline invoice/payment read policies.
7. Apply the new `database/sql/022_financial_access_hardening.sql`. It limits hospital-wide financial reads to hospital administrators and staff explicitly granted financial permissions, while preserving patients' own-record access. It also removes default financial permissions from receptionist and pharmacist role templates and grants hospital administrators laboratory read access.
8. Configure Supabase Auth email confirmation redirect URLs to include the deployed frontend URL.
9. Bootstrap the first platform administrator manually using the profile UUID, through a controlled SQL session.
10. For demonstration inventory and sample clinical records only, review and optionally run `database/seeds/demo_laboratory_pharmacy_prescriptions.sql`. It targets only existing `@patients.demo.afyasmart.test` patients and requires an active doctor and lab technician.

## Important release checks

- Confirm the exact table columns used by all services against the live Supabase schema.
- Verify RLS policies for every clinical, pharmacy, laboratory and financial table.
- Verify every route's permission code is seeded and assigned to the intended role.
- Test registration, email confirmation, login, staff membership approval, patient access and platform administrator actions.
- Test M-Pesa callbacks using sandbox credentials. A sandbox success is simulated and is not proof of a real payment.
- Do not use real patient data during acceptance testing.
