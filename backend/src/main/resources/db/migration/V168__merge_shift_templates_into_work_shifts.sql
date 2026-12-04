-- Store templates and assigned shifts together while retaining the existing template API view.
ALTER TABLE work_shifts DROP CONSTRAINT work_shifts_shift_template_id_fkey;
ALTER TABLE work_shifts ALTER COLUMN staff_profile_id DROP NOT NULL;
ALTER TABLE work_shifts ALTER COLUMN starts_at DROP NOT NULL;
ALTER TABLE work_shifts ALTER COLUMN ends_at DROP NOT NULL;
ALTER TABLE work_shifts
    ADD COLUMN record_type varchar(16) NOT NULL DEFAULT 'ASSIGNMENT',
    ADD COLUMN code varchar(32), ADD COLUMN display_name varchar(80),
    ADD COLUMN starts_at_local time, ADD COLUMN ends_at_local time,
    ADD COLUMN end_day_offset smallint, ADD COLUMN slot_duration_minutes integer,
    ADD COLUMN end_buffer_minutes integer, ADD COLUMN active boolean,
    ADD COLUMN version bigint,
    ADD COLUMN template_reference_type varchar(16) GENERATED ALWAYS AS
        (CASE WHEN shift_template_id IS NOT NULL THEN 'TEMPLATE' END) STORED;

INSERT INTO work_shifts (id, record_type, code, display_name, starts_at_local, ends_at_local,
    end_day_offset, slot_duration_minutes, end_buffer_minutes, active, version, created_at, updated_at)
SELECT id, 'TEMPLATE', code, display_name, starts_at_local, ends_at_local,
    end_day_offset, slot_duration_minutes, end_buffer_minutes, active, version, created_at, updated_at
FROM shift_templates;

ALTER TABLE work_shifts ADD CONSTRAINT uk_work_shifts_id_type UNIQUE (id, record_type);
ALTER TABLE work_shifts ADD CONSTRAINT fk_work_shifts_template_type
    FOREIGN KEY (shift_template_id, template_reference_type) REFERENCES work_shifts (id, record_type) ON DELETE RESTRICT;
ALTER TABLE work_shifts ADD CONSTRAINT ck_work_shifts_record_shape CHECK (
    (record_type = 'ASSIGNMENT' AND staff_profile_id IS NOT NULL AND starts_at IS NOT NULL AND ends_at IS NOT NULL
        AND code IS NULL AND display_name IS NULL AND starts_at_local IS NULL AND ends_at_local IS NULL
        AND end_day_offset IS NULL AND slot_duration_minutes IS NULL AND end_buffer_minutes IS NULL AND active IS NULL AND version IS NULL)
    OR
    (record_type = 'TEMPLATE' AND staff_profile_id IS NULL AND room_id IS NULL AND starts_at IS NULL AND ends_at IS NULL
        AND shift_template_id IS NULL AND code IS NOT NULL AND code ~ '^[A-Z][A-Z0-9_]{0,31}$'
        AND display_name IS NOT NULL AND length(btrim(display_name)) BETWEEN 1 AND 80
        AND starts_at_local IS NOT NULL AND ends_at_local IS NOT NULL AND end_day_offset IS NOT NULL AND end_day_offset IN (0, 1)
        AND slot_duration_minutes IS NOT NULL AND slot_duration_minutes > 0 AND end_buffer_minutes IS NOT NULL AND end_buffer_minutes >= 0
        AND active IS NOT NULL AND version IS NOT NULL AND version >= 0
        AND ends_at_local - starts_at_local + end_day_offset * interval '1 day' >= (slot_duration_minutes + end_buffer_minutes) * interval '1 minute'
        AND ends_at_local - starts_at_local + end_day_offset * interval '1 day' <= interval '1 day'));
CREATE UNIQUE INDEX uk_work_shifts_template_code ON work_shifts (code) WHERE record_type = 'TEMPLATE';
DROP TABLE shift_templates;
CREATE VIEW shift_templates AS
    SELECT id, code, display_name, starts_at_local, ends_at_local, end_day_offset,
           slot_duration_minutes, end_buffer_minutes, active, version, created_at, updated_at
    FROM work_shifts WHERE record_type = 'TEMPLATE' WITH LOCAL CHECK OPTION;
