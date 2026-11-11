
BEGIN;

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    hospital_id UUID REFERENCES public.hospitals(id) ON DELETE CASCADE,
    notification_type TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    delivery_status TEXT NOT NULL DEFAULT 'in_app',
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Repair installations where notifications already existed
-- without the data column.
ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS data JSONB;

UPDATE public.notifications
SET data = '{}'::jsonb
WHERE data IS NULL;

ALTER TABLE public.notifications
    ALTER COLUMN data SET DEFAULT '{}'::jsonb;

ALTER TABLE public.notifications
    ALTER COLUMN data SET NOT NULL;

-- Ensure the JSON column only contains JSON objects.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'notifications_data_object'
          AND conrelid = 'public.notifications'::regclass
    ) THEN
        ALTER TABLE public.notifications
            ADD CONSTRAINT notifications_data_object
            CHECK (jsonb_typeof(data) = 'object');
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS notifications_recipient_created_idx
    ON public.notifications(recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS notifications_recipient_unread_idx
    ON public.notifications(recipient_id, created_at DESC)
    WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS notifications_hospital_created_idx
    ON public.notifications(hospital_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_select_own
    ON public.notifications;

CREATE POLICY notifications_select_own
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (recipient_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own
    ON public.notifications;

CREATE POLICY notifications_update_own
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (recipient_id = auth.uid())
    WITH CHECK (recipient_id = auth.uid());

DROP POLICY IF EXISTS notifications_delete_own
    ON public.notifications;

CREATE POLICY notifications_delete_own
    ON public.notifications
    FOR DELETE
    TO authenticated
    USING (recipient_id = auth.uid());

GRANT SELECT, UPDATE, DELETE
    ON public.notifications
    TO authenticated;


CREATE TABLE IF NOT EXISTS public.notification_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL UNIQUE
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    quiet_hours_start TIME,
    quiet_hours_end TIME,
    language TEXT NOT NULL DEFAULT 'en'
        CHECK (language IN ('en', 'sw')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_preferences_own
    ON public.notification_preferences;

CREATE POLICY notification_preferences_own
    ON public.notification_preferences
    FOR ALL
    TO authenticated
    USING (profile_id = auth.uid())
    WITH CHECK (profile_id = auth.uid());

GRANT SELECT, INSERT, UPDATE
    ON public.notification_preferences
    TO authenticated;


CREATE TABLE IF NOT EXISTS public.notification_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    device_token TEXT NOT NULL,
    platform TEXT NOT NULL
        CHECK (platform IN ('android', 'ios', 'web')),
    device_name TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (profile_id, device_token)
);

ALTER TABLE public.notification_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_devices_own
    ON public.notification_devices;

CREATE POLICY notification_devices_own
    ON public.notification_devices
    FOR ALL
    TO authenticated
    USING (profile_id = auth.uid())
    WITH CHECK (profile_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.notification_devices
    TO authenticated;


CREATE TABLE IF NOT EXISTS public.medication_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    hospital_id UUID
        REFERENCES public.hospitals(id) ON DELETE CASCADE,
    prescription_id UUID
        REFERENCES public.prescriptions(id) ON DELETE SET NULL,
    medication_name TEXT NOT NULL,
    dosage TEXT NOT NULL,
    instructions TEXT,
    reminder_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled'
        CHECK (
            status IN (
                'scheduled',
                'snoozed',
                'completed',
                'cancelled'
            )
        ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS medication_reminders_profile_time_idx
    ON public.medication_reminders(profile_id, reminder_at)
    WHERE status IN ('scheduled', 'snoozed');

ALTER TABLE public.medication_reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS medication_reminders_own
    ON public.medication_reminders;

CREATE POLICY medication_reminders_own
    ON public.medication_reminders
    FOR SELECT
    TO authenticated
    USING (profile_id = auth.uid());

DROP POLICY IF EXISTS medication_reminders_update_own
    ON public.medication_reminders;

CREATE POLICY medication_reminders_update_own
    ON public.medication_reminders
    FOR UPDATE
    TO authenticated
    USING (profile_id = auth.uid())
    WITH CHECK (profile_id = auth.uid());

GRANT SELECT, UPDATE
    ON public.medication_reminders
    TO authenticated;


CREATE TABLE IF NOT EXISTS public.medication_reminder_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reminder_id UUID NOT NULL
        REFERENCES public.medication_reminders(id) ON DELETE CASCADE,
    profile_id UUID NOT NULL
        REFERENCES public.profiles(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL
        CHECK (event_type IN ('taken', 'skipped')),
    reason TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS medication_reminder_events_profile_idx
    ON public.medication_reminder_events(profile_id, recorded_at DESC);

ALTER TABLE public.medication_reminder_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS medication_reminder_events_own
    ON public.medication_reminder_events;

CREATE POLICY medication_reminder_events_own
    ON public.medication_reminder_events
    FOR SELECT
    TO authenticated
    USING (profile_id = auth.uid());

GRANT SELECT
    ON public.medication_reminder_events
    TO authenticated;


-- Appointment notifications are created by AppointmentService.
-- Avoid a second database trigger creating duplicate notifications
-- for the same appointment events.
DROP TRIGGER IF EXISTS appointments_notify_changes
    ON public.appointments;

DROP FUNCTION IF EXISTS public.notify_appointment_changes();


NOTIFY pgrst, 'reload schema';

COMMIT;
