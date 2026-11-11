
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS public.appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
    doctor_membership_id UUID NOT NULL REFERENCES public.hospital_memberships(id) ON DELETE RESTRICT,
    appointment_number TEXT NOT NULL,
    appointment_type TEXT NOT NULL DEFAULT 'consultation',
    reason TEXT,
    appointment_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    proposed_start_time TIME,
    proposed_end_time TIME,
    status TEXT NOT NULL DEFAULT 'pending',
    payment_status TEXT NOT NULL DEFAULT 'pending',
    payment_method TEXT,
    cancellation_reason TEXT,
    notes TEXT,
    completed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT appointments_time_check
        CHECK (end_time > start_time),

    CONSTRAINT appointments_proposed_time_check
        CHECK (
            (proposed_start_time IS NULL AND proposed_end_time IS NULL)
            OR
            (
                proposed_start_time IS NOT NULL
                AND proposed_end_time IS NOT NULL
                AND proposed_end_time > proposed_start_time
            )
        ),

    CONSTRAINT appointments_status_check
        CHECK (
            status IN (
                'pending',
                'confirmed',
                'completed',
                'cancelled',
                'no_show'
            )
        ),

    CONSTRAINT appointments_payment_status_check
        CHECK (
            payment_status IN (
                'pending',
                'paid',
                'failed',
                'refunded',
                'waived'
            )
        ),

    CONSTRAINT appointments_type_check
        CHECK (
            appointment_type IN (
                'consultation',
                'follow_up',
                'emergency',
                'telemedicine'
            )
        ),

    CONSTRAINT appointments_payment_method_check
        CHECK (
            payment_method IS NULL
            OR payment_method IN (
                'mpesa',
                'cash',
                'card',
                'bank',
                'insurance'
            )
        ),

    CONSTRAINT appointments_hospital_number_unique
        UNIQUE (hospital_id, appointment_number)
);

-- Add columns to installations where the appointments table
-- was created by an earlier version of this migration.
ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS proposed_start_time TIME;

ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS proposed_end_time TIME;

ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS completed_by UUID
        REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Keep the appointment status constraint aligned with the
-- service's supported statuses.
ALTER TABLE public.appointments
    DROP CONSTRAINT IF EXISTS appointments_status_check;

ALTER TABLE public.appointments
    ADD CONSTRAINT appointments_status_check
    CHECK (
        status IN (
            'pending',
            'confirmed',
            'completed',
            'cancelled',
            'no_show'
        )
    );

CREATE INDEX IF NOT EXISTS idx_appointments_hospital_date
    ON public.appointments(hospital_id, appointment_date);

CREATE INDEX IF NOT EXISTS idx_appointments_patient
    ON public.appointments(patient_id);

CREATE INDEX IF NOT EXISTS idx_appointments_doctor
    ON public.appointments(doctor_membership_id);

CREATE INDEX IF NOT EXISTS idx_appointments_status
    ON public.appointments(status);

CREATE INDEX IF NOT EXISTS idx_appointments_payment_status
    ON public.appointments(payment_status);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'appointments_doctor_no_overlap'
          AND conrelid = 'public.appointments'::regclass
    ) THEN
        ALTER TABLE public.appointments
            ADD CONSTRAINT appointments_doctor_no_overlap
            EXCLUDE USING gist (
                doctor_membership_id WITH =,
                appointment_date WITH =,
                (
                    tsrange(
                        appointment_date + start_time,
                        appointment_date + end_time,
                        '[)'
                    )
                ) WITH &&
            )
            WHERE (
                status IN ('pending', 'confirmed')
            );
    END IF;
END
$$;

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
