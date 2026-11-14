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


