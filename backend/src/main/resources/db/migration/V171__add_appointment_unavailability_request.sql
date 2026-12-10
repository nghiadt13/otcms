ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS unavailability_request_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_unavailability_request
    ON appointments (unavailability_request_id)
    WHERE unavailability_request_id IS NOT NULL;
