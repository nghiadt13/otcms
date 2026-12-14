-- Add optional phone and service type columns for unified reception walk-in tickets.
-- Zero new tables are created.

ALTER TABLE queue_entries
    ADD COLUMN IF NOT EXISTS counter_phone varchar(20) NULL,
    ADD COLUMN IF NOT EXISTS counter_service_type varchar(32) NULL;

ALTER TABLE queue_entries
    DROP CONSTRAINT IF EXISTS ck_queue_entries_counter_service_type;
ALTER TABLE queue_entries
    ADD CONSTRAINT ck_queue_entries_counter_service_type CHECK (
        counter_service_type IS NULL
        OR counter_service_type IN ('BOOKING', 'APPOINTMENT_PAYMENT', 'CLINICAL_ORDER_PAYMENT')
    );
