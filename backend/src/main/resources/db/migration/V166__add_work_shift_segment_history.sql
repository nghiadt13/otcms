-- Preserve the identity and state of segments without introducing another table.
ALTER TABLE work_shifts
    ADD COLUMN origin_shift_id uuid,
    ADD COLUMN segment_status varchar(16) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN segment_effective_at timestamptz,
    ADD COLUMN transferred_to_staff_id uuid REFERENCES staff_profiles(id) ON DELETE RESTRICT;

UPDATE work_shifts SET origin_shift_id = id;
ALTER TABLE work_shifts ADD CONSTRAINT ck_work_shifts_segment_status
    CHECK (segment_status IN ('ACTIVE', 'CANCELLED', 'TRANSFERRED'));

CREATE INDEX ix_work_shifts_origin ON work_shifts (origin_shift_id, staff_profile_id, starts_at);
