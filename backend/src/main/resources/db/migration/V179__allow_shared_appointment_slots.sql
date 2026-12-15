-- Allow multiple patients to select the same expected arrival slot for a doctor.
-- Slot availability is still governed by shift publication, doctor unavailability, and admin-blocked slots.
ALTER TABLE appointments
    DROP CONSTRAINT IF EXISTS ex_appointments_doctor_occupied_range;
