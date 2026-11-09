# Afya Smart V2

**Afya Smart V2** is a multi-hospital digital healthcare platform built to connect patients, healthcare professionals and hospital administrators through one integrated system.

The platform is developed using **React, Vite, Flask and Supabase**, with support for hospital-specific user management, healthcare workflows and secure data management.

## Live Application

| Service | URL |
|---|---|
| **Frontend Application** | https://afya-smart-cg0r.onrender.com |
| **Backend API** | https://afya-smart-v2.onrender.com |
| **Supabase Project** | https://djteafukaweknstpmvqq.supabase.co |
| **GitHub Repository** | https://github.com/Joseph250-code/afya-smart-v2 |

Open the [Afya Smart V2 application](https://afya-smart-cg0r.onrender.com) to access the live platform.

## Technology Stack

- **Frontend:** React and Vite
- **Backend:** Python and Flask
- **Database:** Supabase PostgreSQL
- **Authentication:** Supabase Auth
- **API:** REST API
- **Deployment:** Render
- **Version Control:** Git and GitHub

## Core Platform Features

- Multi-hospital management and registration.
- Patient account registration and hospital linking.
- Role-based access for patients and healthcare personnel.
- Appointment management.
- Electronic medical records.
- Prescriptions and pharmacy management.
- Laboratory management.
- Hospital billing and payment tracking.
- Notifications and healthcare reminders.
- Hospital administration and platform administration.

## Repository Layout

```text
afya-smart-v2/
│
├── backend/
│   ├── routes/
│   ├── services/
│   ├── middleware/
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   └── ...
│
├── database/
│   ├── migrations/
│   └── security/
│
├── tests/
│
├── wsgi.py
├── requirements.txt
├── DEPLOYMENT.md
└── README.md
```

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/Joseph250-code/afya-smart-v2.git
cd afya-smart-v2
```

### 2. Configure environment variables

Create the backend environment file using:

```text
backend/.env.example
```

Create the frontend environment file using:

```text
frontend/.env.example
```

Configure the required environment variables for your local Supabase project and application environment.

### 3. Install backend dependencies

```bash
pip install -r requirements.txt
```

### 4. Start the backend

Run the application using either:

```bash
gunicorn wsgi:app --bind 0.0.0.0:5000
```

Or:

```bash
python -m backend.run
```

### 5. Start the frontend

Navigate into the frontend directory:

```bash
cd frontend
npm install
npm run dev
```

The Vite development server will provide a local frontend address in the terminal.

## Security and Deployment

- Never commit `.env` files or expose secret credentials.
- Never expose the Supabase service-role key in frontend code.
- Configure Supabase Row Level Security (RLS) policies for protected database operations.
- Validate database schema assumptions against the target Supabase project.
- Test role-based permissions before production deployment.
- Configure production frontend and backend environment variables securely.

For deployment instructions, see [DEPLOYMENT.md](DEPLOYMENT.md).

## Testing and Limitations

The included tests check basic application registration and authentication-token propagation.

Before production use, complete database validation, RLS verification, role-based acceptance testing and end-to-end workflow testing.

**Payment notice:** M-Pesa sandbox transactions are simulated transactions and do not represent real payments.

## Project Information

**Project:** Afya Smart V2  
**Category:** Digital Healthcare Management Platform  
**Architecture:** Multi-hospital platform  
**Development Stack:** React, Vite, Flask and Supabase  
**Deployment:** Render and Supabase

---

*Afya Smart V2 aims to make healthcare administration and patient services more accessible, connected and efficient.*


## Latest workflow and access-control updates

The current source includes the following additional workflows:

- Appointment requests stay pending until the assigned doctor approves the requested time, proposes an alternative, or declines with a reason. Alternative times require patient acceptance. Appointment invoices are created only after confirmation.
- Patient billing APIs return only the authenticated patient's own invoices, payments and outstanding balance. Hospital-wide invoice and payment reads are restricted to an active hospital administrator for the selected hospital.
- Hospital administration exposes pending staff membership applications, department management, hospital-scoped role permission overrides and audit-log access.
- Laboratory requests and results are scoped by role. Lab technicians record results; the requesting doctor or hospital administrator releases results to the patient.
- Pharmacy catalogue and stock management are connected to prescription creation and dispensing. Prescriptions are linked to medicines in the hospital catalogue and expired prescriptions are blocked from dispensing.
- In-app notifications are persisted and visible to the authenticated recipient.

### Database changes required

Before deploying the matching backend/frontend changes, back up Supabase and apply:

1. Existing migrations `001` through `018` that have not already been applied.
2. `database/migrations/hospital_admin_permissions.sql` if not already applied.
3. The existing `database/sql/019_platform_admin_atomic.sql` and `database/sql/020_platform_admin_bootstrap.sql` only according to the checks in `DEPLOYMENT.md`.
4. `database/sql/021_appointment_review_notifications.sql`.

The new `021` SQL adds appointment review fields and confirmed-slot overlap protection, notifications, laboratory result review/release, hospital-specific role permission overrides, and tighter billing/payment read policies.

### Optional demonstration data

`database/seeds/demo_laboratory_pharmacy_prescriptions.sql` adds sample pharmacy inventory, three laboratory demonstration cases and two expired demonstration prescriptions. It only targets existing Supabase Auth users whose email ends in `@patients.demo.afyasmart.test`. It does not overwrite existing patient records. The sample clinical text is explicitly marked as demonstration-only and must not be used for treatment. Run it manually only after approving an active doctor and laboratory technician membership in the demo hospital.
