
CREATE TABLE IF NOT EXISTS public.medical_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
    appointment_id UUID UNIQUE REFERENCES public.appointments(id) ON DELETE RESTRICT,
    doctor_membership_id UUID NOT NULL REFERENCES public.hospital_memberships(id) ON DELETE RESTRICT,
    record_number TEXT NOT NULL,
    record_type TEXT NOT NULL DEFAULT 'consultation',
    chief_complaint TEXT,
    symptoms TEXT,
    examination_findings TEXT,
    diagnosis TEXT,
    assessment TEXT,
    treatment_plan TEXT,
    clinical_notes TEXT,
    follow_up_date DATE,
    record_status TEXT NOT NULL DEFAULT 'draft',
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    finalized_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT medical_records_number_unique
        UNIQUE (hospital_id, record_number),

    CONSTRAINT medical_records_type_check
        CHECK (
            record_type IN (
                'consultation',
                'follow_up',
                'emergency',
                'progress',
                'discharge'
            )
        ),

    CONSTRAINT medical_records_status_check
        CHECK (
            record_status IN (
                'draft',
                'finalized'
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_medical_records_hospital
    ON public.medical_records(hospital_id);

CREATE INDEX IF NOT EXISTS idx_medical_records_patient
    ON public.medical_records(patient_id);

CREATE INDEX IF NOT EXISTS idx_medical_records_appointment
    ON public.medical_records(appointment_id);

CREATE INDEX IF NOT EXISTS idx_medical_records_doctor
    ON public.medical_records(doctor_membership_id);

CREATE INDEX IF NOT EXISTS idx_medical_records_created
    ON public.medical_records(created_at DESC);

ALTER TABLE public.medical_records ENABLE ROW LEVEL SECURITY;
