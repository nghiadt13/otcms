-- Unified reception counter queue (plain daily numbers 1, 2, 3...) reusing queue_entries (stage = 'RECEPTION').
-- Zero new tables are created.

ALTER TABLE queue_entries
    ALTER COLUMN visit_id DROP NOT NULL,
    ADD COLUMN IF NOT EXISTS appointment_id uuid NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS service_order_round_id uuid NULL REFERENCES service_order_rounds(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS counter_display_name varchar(120) NULL,
    ADD COLUMN IF NOT EXISTS ticket_token varchar(64) NULL;

ALTER TABLE queue_entries
    DROP CONSTRAINT IF EXISTS ck_queue_entries_non_reception_visit;
ALTER TABLE queue_entries
    ADD CONSTRAINT ck_queue_entries_non_reception_visit CHECK (
        stage = 'RECEPTION' OR visit_id IS NOT NULL
    );

ALTER TABLE queue_entries DROP CONSTRAINT IF EXISTS ck_queue_entries_reception;
ALTER TABLE queue_entries ADD CONSTRAINT ck_queue_entries_reception CHECK (
    stage <> 'RECEPTION' OR (
        arrived_at IS NOT NULL
        AND doctor_profile_id IS NULL AND room_id IS NULL AND service_id IS NULL
        AND queued_at IS NULL AND started_at IS NULL AND awaiting_at IS NULL AND finished_at IS NULL
        AND (
            (clinic_date IS NULL AND queue_number IS NULL)
            OR (clinic_date IS NOT NULL AND queue_number IS NOT NULL AND queue_number > 0)
        )
        AND (
            (status IN ('WAITING', 'CALLED', 'ABSENT') AND left_at IS NULL AND exit_reason IS NULL)
            OR (status = 'LEFT_RECEPTION' AND left_at IS NOT NULL
                AND exit_reason IS NOT NULL
                AND exit_reason IN ('CARE_STARTED', 'CANCELLED', 'VISIT_CLOSED', 'NO_SHOW_EXPIRED'))
        )
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_queue_entries_reception_daily_number
    ON queue_entries (clinic_date, queue_number)
    WHERE stage = 'RECEPTION' AND clinic_date IS NOT NULL AND queue_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_queue_entries_reception_ticket_token
    ON queue_entries (ticket_token)
    WHERE ticket_token IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_queue_entries_reception_active_appointment
    ON queue_entries (appointment_id)
    WHERE stage = 'RECEPTION' AND appointment_id IS NOT NULL AND status IN ('WAITING', 'CALLED', 'ABSENT');

CREATE UNIQUE INDEX IF NOT EXISTS uq_queue_entries_reception_active_round
    ON queue_entries (service_order_round_id)
    WHERE stage = 'RECEPTION' AND service_order_round_id IS NOT NULL AND status IN ('WAITING', 'CALLED', 'ABSENT');

CREATE INDEX IF NOT EXISTS ix_queue_entries_reception_clinic_date
    ON queue_entries (clinic_date, queue_number)
    WHERE stage = 'RECEPTION';

-- Preserve legacy strict guards for walk-in visit rows while allowing unified RECEPTION counter tickets
-- (public walk-in without visit_id yet, unpaid appointments, and cash clinical order rounds).
CREATE OR REPLACE FUNCTION enforce_walk_in_reception_queue_visit() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    visit_source VARCHAR(16);
    visit_arrived_at TIMESTAMPTZ;
BEGIN
    IF NEW.stage <> 'RECEPTION' THEN
        RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' AND NEW.status IS DISTINCT FROM 'WAITING' THEN
        RAISE EXCEPTION 'new reception queue entries must start in WAITING' USING ERRCODE = '23514';
    END IF;
    IF NEW.visit_id IS NOT NULL AND NEW.service_order_round_id IS NULL AND NEW.appointment_id IS NULL THEN
        SELECT source, arrived_at INTO visit_source, visit_arrived_at
        FROM visits WHERE id = NEW.visit_id FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'queue entry Visit does not exist' USING ERRCODE = '23503';
        END IF;
        IF visit_source IS DISTINCT FROM 'WALK_IN' THEN
            RAISE EXCEPTION 'only WALK_IN Visits may enter reception queue' USING ERRCODE = '23514';
        END IF;
        IF NEW.arrived_at IS DISTINCT FROM visit_arrived_at THEN
            RAISE EXCEPTION 'queue entry arrival time must match Visit arrival time' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Allow unified reception lifecycle: WAITING <-> CALLED <-> ABSENT -> LEFT_RECEPTION.
-- Allow attaching visit_id once (NULL -> UUID) when a walk-in ticket is converted to a visit.
CREATE OR REPLACE FUNCTION protect_walk_in_reception_queue_entry_lifecycle() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.stage IS DISTINCT FROM 'RECEPTION' THEN
        RETURN NEW;
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.stage IS DISTINCT FROM OLD.stage
       OR (OLD.visit_id IS NOT NULL AND NEW.visit_id IS DISTINCT FROM OLD.visit_id)
       OR NEW.arrived_at IS DISTINCT FROM OLD.arrived_at
       OR NEW.entered_at IS DISTINCT FROM OLD.entered_at
       OR NEW.clinic_date IS DISTINCT FROM OLD.clinic_date
       OR NEW.queue_number IS DISTINCT FROM OLD.queue_number
       OR NEW.appointment_id IS DISTINCT FROM OLD.appointment_id
       OR NEW.service_order_round_id IS DISTINCT FROM OLD.service_order_round_id
       OR NEW.ticket_token IS DISTINCT FROM OLD.ticket_token THEN
        RAISE EXCEPTION 'reception queue entry identity and arrival fields are immutable' USING ERRCODE = '55000';
    END IF;
    IF OLD.status = 'LEFT_RECEPTION' THEN
        RAISE EXCEPTION 'closed reception queue entries cannot be reopened or changed' USING ERRCODE = '55000';
    END IF;
    IF NEW.status NOT IN ('WAITING', 'CALLED', 'ABSENT', 'LEFT_RECEPTION') THEN
        RAISE EXCEPTION 'invalid reception queue status transition' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
