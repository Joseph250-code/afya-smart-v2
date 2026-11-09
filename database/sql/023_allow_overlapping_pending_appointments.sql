BEGIN;

-- Pending requests are not bookings. Multiple patients may request the
-- same slot; only confirmed appointments reserve a doctor's time.
ALTER TABLE public.appointments
    DROP CONSTRAINT IF EXISTS appointments_doctor_no_overlap;

ALTER TABLE public.appointments
    ADD CONSTRAINT appointments_doctor_no_overlap
    EXCLUDE USING gist (
        doctor_membership_id WITH =,
        appointment_date WITH =,
        (tsrange(appointment_date + start_time,
                appointment_date + end_time, '[)')) WITH &&
    )
    WHERE (status = 'confirmed');

COMMIT;
