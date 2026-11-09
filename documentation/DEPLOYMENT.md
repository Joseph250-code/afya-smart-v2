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
5. Configure Supabase Auth email confirmation redirect URLs to include the deployed frontend URL.
6. Bootstrap the first platform administrator manually using the profile UUID, through a controlled SQL session.

## Important release checks

- Confirm the exact table columns used by all services against the live Supabase schema.
- Verify RLS policies for every clinical, pharmacy, laboratory and financial table.
- Verify every route's permission code is seeded and assigned to the intended role.
- Test registration, email confirmation, login, staff membership approval, patient access and platform administrator actions.
- Test M-Pesa callbacks using sandbox credentials. A sandbox success is simulated and is not proof of a real payment.
- Do not use real patient data during acceptance testing.

## Afya Smart V2 follow-up migrations

For the notification, financial-access and appointment-overlap fixes in the reviewed build, inspect the current Supabase migration history and then apply, in order, `database/sql/021_notifications_and_reminders.sql`, `database/sql/022_financial_access_hardening.sql`, and `database/sql/023_allow_overlapping_pending_appointments.sql`, and `database/sql/024_registration_and_hospital_setup.sql`. Back up the database first. Do not rerun platform administrator bootstrap scripts against an existing production account.
