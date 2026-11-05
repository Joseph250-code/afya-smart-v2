
CREATE TABLE IF NOT EXISTS public.patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    patient_number TEXT NOT NULL,
    registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
    patient_status TEXT NOT NULL DEFAULT 'active',
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT patients_status_check
        CHECK (patient_status IN ('active', 'archived', 'deceased')),

    CONSTRAINT patients_hospital_number_unique
        UNIQUE (hospital_id, patient_number),

    CONSTRAINT patients_hospital_profile_unique
        UNIQUE (hospital_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.patient_emergency_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
    contact_name TEXT NOT NULL,
    relationship TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT,
    priority INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT emergency_contact_priority_check
        CHECK (priority >= 1),

    CONSTRAINT emergency_contact_priority_unique
        UNIQUE (patient_id, priority)
);

CREATE INDEX IF NOT EXISTS idx_patients_hospital_id
    ON public.patients(hospital_id);

CREATE INDEX IF NOT EXISTS idx_patients_profile_id
    ON public.patients(profile_id);

CREATE INDEX IF NOT EXISTS idx_patients_patient_number
    ON public.patients(patient_number);

CREATE INDEX IF NOT EXISTS idx_patients_status
    ON public.patients(patient_status);

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_patient_id
    ON public.patient_emergency_contacts(patient_id);

ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.patient_emergency_contacts ENABLE ROW LEVEL SECURITY;
