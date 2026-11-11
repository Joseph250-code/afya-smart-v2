
-- ============================================================
-- 014_laboratory_module.sql
-- Afya Smart V2
-- Laboratory requests and results
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Laboratory requests
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.laboratory_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL
        REFERENCES public.hospitals(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL
        REFERENCES public.patients(id) ON DELETE RESTRICT,
    appointment_id UUID
        REFERENCES public.appointments(id) ON DELETE SET NULL,
    test_name TEXT NOT NULL,
    test_category TEXT,
    clinical_notes TEXT,
    priority TEXT NOT NULL DEFAULT 'normal',
    request_status TEXT NOT NULL DEFAULT 'pending',
    requested_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT laboratory_requests_priority_check
        CHECK (priority IN ('normal', 'urgent', 'emergency')),

    CONSTRAINT laboratory_requests_status_check
        CHECK (
            request_status IN (
                'pending',
                'in_progress',
                'completed',
                'cancelled'
            )
        )
);


-- ------------------------------------------------------------
-- 2. Laboratory results
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.laboratory_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL
        REFERENCES public.hospitals(id) ON DELETE CASCADE,
    request_id UUID NOT NULL
        REFERENCES public.laboratory_requests(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL
        REFERENCES public.patients(id) ON DELETE RESTRICT,
    result_value TEXT NOT NULL,
    result_unit TEXT,
    reference_range TEXT,
    interpretation TEXT,
    result_status TEXT NOT NULL DEFAULT 'pending_review',
    notes TEXT,
    recorded_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT laboratory_results_status_check
        CHECK (
            result_status IN (
                'normal',
                'abnormal',
                'critical',
                'pending_review'
            )
        )
);


-- ------------------------------------------------------------
-- 3. Indexes
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_laboratory_requests_hospital
    ON public.laboratory_requests (hospital_id);

CREATE INDEX IF NOT EXISTS idx_laboratory_requests_patient
    ON public.laboratory_requests (patient_id);

CREATE INDEX IF NOT EXISTS idx_laboratory_requests_status
    ON public.laboratory_requests (hospital_id, request_status);

CREATE INDEX IF NOT EXISTS idx_laboratory_requests_created
    ON public.laboratory_requests (hospital_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_laboratory_results_request
    ON public.laboratory_results (request_id);

CREATE INDEX IF NOT EXISTS idx_laboratory_results_patient
    ON public.laboratory_results (patient_id);

CREATE INDEX IF NOT EXISTS idx_laboratory_results_hospital
    ON public.laboratory_results (hospital_id);


-- ------------------------------------------------------------
-- 4. Validate laboratory result relationships
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validate_laboratory_result_relationships()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_request RECORD;
    v_patient_hospital UUID;
BEGIN
    SELECT
        id,
        hospital_id,
        patient_id
    INTO v_request
    FROM public.laboratory_requests
    WHERE id = NEW.request_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Laboratory request does not exist';
    END IF;

    IF NEW.hospital_id IS DISTINCT FROM v_request.hospital_id THEN
        RAISE EXCEPTION
            'Laboratory result hospital does not match request hospital';
    END IF;

    IF NEW.patient_id IS DISTINCT FROM v_request.patient_id THEN
        RAISE EXCEPTION
            'Laboratory result patient does not match request patient';
    END IF;

    SELECT hospital_id
    INTO v_patient_hospital
    FROM public.patients
    WHERE id = NEW.patient_id;

    IF NOT FOUND
       OR v_patient_hospital IS DISTINCT FROM NEW.hospital_id THEN
        RAISE EXCEPTION
            'Laboratory result patient does not belong to this hospital';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_laboratory_result_relationships
    ON public.laboratory_results;

CREATE TRIGGER trg_validate_laboratory_result_relationships
BEFORE INSERT OR UPDATE
ON public.laboratory_results
FOR EACH ROW
EXECUTE FUNCTION public.validate_laboratory_result_relationships();


-- ------------------------------------------------------------
-- 5. Validate laboratory request relationships
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validate_laboratory_request_relationships()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
    v_patient_hospital UUID;
    v_appointment RECORD;
BEGIN
    SELECT hospital_id
    INTO v_patient_hospital
    FROM public.patients
    WHERE id = NEW.patient_id;

    IF NOT FOUND
       OR v_patient_hospital IS DISTINCT FROM NEW.hospital_id THEN
        RAISE EXCEPTION
            'Patient does not belong to this hospital';
    END IF;

    IF NEW.appointment_id IS NOT NULL THEN
        SELECT
            hospital_id,
            patient_id
        INTO v_appointment
        FROM public.appointments
        WHERE id = NEW.appointment_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'Appointment does not exist';
        END IF;

        IF v_appointment.hospital_id IS DISTINCT FROM NEW.hospital_id
           OR v_appointment.patient_id IS DISTINCT FROM NEW.patient_id THEN
            RAISE EXCEPTION
                'Appointment does not match laboratory request';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_laboratory_request_relationships
    ON public.laboratory_requests;

CREATE TRIGGER trg_validate_laboratory_request_relationships
BEFORE INSERT OR UPDATE
ON public.laboratory_requests
FOR EACH ROW
EXECUTE FUNCTION public.validate_laboratory_request_relationships();


-- ------------------------------------------------------------
-- 6. Row-level security
-- ------------------------------------------------------------

ALTER TABLE public.laboratory_requests
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.laboratory_results
    ENABLE ROW LEVEL SECURITY;

-- No authenticated-user policies are created here.
-- Laboratory access is routed through the trusted backend,
-- which uses the service_role key and performs role checks.
-- Never expose the service_role key to frontend code.


-- ------------------------------------------------------------
-- 7. Backend privileges
-- ------------------------------------------------------------

GRANT ALL ON public.laboratory_requests TO service_role;
GRANT ALL ON public.laboratory_results TO service_role;

COMMIT;

-- ============================================================
-- END 014_laboratory_module.sql
-- ============================================================
