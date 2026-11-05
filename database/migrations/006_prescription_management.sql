
CREATE TABLE IF NOT EXISTS public.prescriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
    medical_record_id UUID NOT NULL REFERENCES public.medical_records(id) ON DELETE RESTRICT,
    doctor_membership_id UUID NOT NULL REFERENCES public.hospital_memberships(id) ON DELETE RESTRICT,
    prescription_number TEXT NOT NULL,
    prescription_status TEXT NOT NULL DEFAULT 'draft',
    clinical_instructions TEXT,
    valid_until DATE,
    issued_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT prescriptions_number_unique
        UNIQUE (hospital_id, prescription_number),

    CONSTRAINT prescriptions_status_check
        CHECK (
            prescription_status IN (
                'draft',
                'issued',
                'cancelled'
            )
        )
);

CREATE TABLE IF NOT EXISTS public.prescription_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prescription_id UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
    medicine_name TEXT NOT NULL,
    strength TEXT,
    dosage TEXT NOT NULL,
    route TEXT NOT NULL,
    frequency TEXT NOT NULL,
    duration_days INTEGER NOT NULL,
    quantity NUMERIC(10,2) NOT NULL,
    instructions TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT prescription_items_duration_check
        CHECK (duration_days > 0),

    CONSTRAINT prescription_items_quantity_check
        CHECK (quantity > 0),

    CONSTRAINT prescription_items_route_check
        CHECK (
            route IN (
                'oral',
                'topical',
                'intravenous',
                'intramuscular',
                'subcutaneous',
                'inhalation',
                'ophthalmic',
                'otic',
                'rectal',
                'other'
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_hospital
    ON public.prescriptions(hospital_id);

CREATE INDEX IF NOT EXISTS idx_prescriptions_patient
    ON public.prescriptions(patient_id);

CREATE INDEX IF NOT EXISTS idx_prescriptions_record
    ON public.prescriptions(medical_record_id);

CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor
    ON public.prescriptions(doctor_membership_id);

CREATE INDEX IF NOT EXISTS idx_prescriptions_status
    ON public.prescriptions(prescription_status);

CREATE INDEX IF NOT EXISTS idx_prescription_items_prescription
    ON public.prescription_items(prescription_id);

ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_items ENABLE ROW LEVEL SECURITY;
