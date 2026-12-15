-- Restore 1-1 exclusive doctor occupancy constraint dropped by V179.
ALTER TABLE appointments
    DROP CONSTRAINT IF EXISTS ex_appointments_doctor_occupied_range;

ALTER TABLE appointments
    ADD CONSTRAINT ex_appointments_doctor_occupied_range
        EXCLUDE USING gist (
            doctor_profile_id WITH =,
            tstzrange(start_time, occupied_until, '[)') WITH &&
        )
        WHERE (status IN ('AWAITING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'));
