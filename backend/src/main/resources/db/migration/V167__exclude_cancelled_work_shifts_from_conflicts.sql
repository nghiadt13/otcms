ALTER TABLE work_shifts DROP CONSTRAINT ex_work_shifts_staff_no_overlap;
ALTER TABLE work_shifts DROP CONSTRAINT ex_work_shifts_room_no_overlap;

ALTER TABLE work_shifts ADD CONSTRAINT ex_work_shifts_staff_no_overlap EXCLUDE USING gist
    (staff_profile_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
    WHERE (segment_status = 'ACTIVE');
ALTER TABLE work_shifts ADD CONSTRAINT ex_work_shifts_room_no_overlap EXCLUDE USING gist
    (room_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
    WHERE (room_id IS NOT NULL AND segment_status = 'ACTIVE');
