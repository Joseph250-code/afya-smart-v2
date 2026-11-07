# Afya Smart V2

Afya Smart V2 is a multi-hospital healthcare platform built with React/Vite,
Flask and Supabase.

## Repository layout

- `backend/`: Flask API, route blueprints, services and middleware.
- `frontend/`: React/Vite application.
- `database/`: Supabase PostgreSQL migrations and security SQL.
- `tests/`: automated checks.
- `wsgi.py`: Gunicorn entry point.
- `DEPLOYMENT.md`: Render and Supabase deployment instructions.

## Local setup

1. Create backend environment variables from `backend/.env.example`.
2. Create frontend environment variables from `frontend/.env.example`.
3. Install backend dependencies with `pip install -r requirements.txt`.
4. Start the backend with `gunicorn wsgi:app --bind 0.0.0.0:5000` or `python -m backend.run`.
5. In `frontend/`, run `npm install` then `npm run dev`.

Never commit `.env` files or expose the Supabase service-role key to the browser.

## Important

The included tests check basic app registration and authentication-token propagation.
Before production, validate all database column assumptions and RLS policies against
the target Supabase project, and complete role-based acceptance tests. M-Pesa sandbox
transactions are simulated and are not real payments.
