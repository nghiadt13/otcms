ALTER TABLE work_shifts
    ADD COLUMN booking_published_at timestamptz,
    ADD COLUMN blocked_slot_starts jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD CONSTRAINT ck_work_shifts_blocked_slot_starts_array
        CHECK (jsonb_typeof(blocked_slot_starts) = 'array');

-- Existing doctor shifts already contributed to availability. Keep that behavior across the migration.
UPDATE work_shifts AS shift
SET booking_published_at = shift.created_at
FROM staff_profiles AS profile
WHERE profile.id = shift.staff_profile_id
  AND profile.is_doctor = true;
