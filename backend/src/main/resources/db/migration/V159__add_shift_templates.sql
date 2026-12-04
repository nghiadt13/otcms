-- Shift definitions are shared configuration; assigned shifts retain their own times.
CREATE TABLE shift_templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(32) NOT NULL UNIQUE,
    display_name varchar(80) NOT NULL,
    starts_at_local time NOT NULL,
    ends_at_local time NOT NULL,
    end_day_offset smallint NOT NULL DEFAULT 0,
    slot_duration_minutes integer NOT NULL DEFAULT 30,
    end_buffer_minutes integer NOT NULL DEFAULT 30,
    active boolean NOT NULL DEFAULT true,
    version bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_shift_templates_code CHECK (code ~ '^[A-Z][A-Z0-9_]{0,31}$'),
    CONSTRAINT ck_shift_templates_name CHECK (length(btrim(display_name)) BETWEEN 1 AND 80),
    CONSTRAINT ck_shift_templates_day_offset CHECK (end_day_offset IN (0, 1)),
    CONSTRAINT ck_shift_templates_duration CHECK (
        slot_duration_minutes > 0 AND end_buffer_minutes >= 0
        AND (ends_at_local - starts_at_local + end_day_offset * interval '1 day')
            >= (slot_duration_minutes + end_buffer_minutes) * interval '1 minute'
        AND (ends_at_local - starts_at_local + end_day_offset * interval '1 day') <= interval '1 day'
    ),
    CONSTRAINT ck_shift_templates_version CHECK (version >= 0)
);

INSERT INTO shift_templates (code, display_name, starts_at_local, ends_at_local)
VALUES ('MORNING', 'Ca sáng', '07:00', '12:00'),
       ('AFTERNOON', 'Ca chiều', '13:00', '17:00'),
       ('EVENING', 'Ca tối', '17:00', '21:00');

-- Keep existing shift instants. Only exact local-time matches are linked after the new columns are added.
ALTER TABLE work_shifts
    ADD COLUMN shift_template_id uuid REFERENCES shift_templates(id) ON DELETE RESTRICT,
    ADD COLUMN slot_duration_minutes_snapshot integer,
    ADD COLUMN end_buffer_minutes_snapshot integer,
    ADD CONSTRAINT ck_work_shifts_template_snapshot CHECK (
        (shift_template_id IS NULL AND slot_duration_minutes_snapshot IS NULL AND end_buffer_minutes_snapshot IS NULL)
        OR (shift_template_id IS NOT NULL AND slot_duration_minutes_snapshot IS NOT NULL
            AND end_buffer_minutes_snapshot IS NOT NULL
            AND slot_duration_minutes_snapshot > 0 AND end_buffer_minutes_snapshot >= 0)
    );

-- Backfill only legacy intervals whose local start/end exactly match a seeded template.
-- Custom intervals remain valid, but keep NULL template metadata and the existing times.
UPDATE work_shifts AS shift
SET shift_template_id = template.id,
    slot_duration_minutes_snapshot = template.slot_duration_minutes,
    end_buffer_minutes_snapshot = template.end_buffer_minutes
FROM shift_templates AS template
WHERE (shift.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::time = template.starts_at_local
  AND (shift.ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::time = template.ends_at_local
  AND ((shift.ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
       - (shift.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) = template.end_day_offset;

CREATE INDEX ix_work_shifts_template ON work_shifts (shift_template_id) WHERE shift_template_id IS NOT NULL;
