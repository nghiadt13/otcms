-- Add date-only expected follow-up date to clinical examinations (UC42 / BR-63 / NF-09).
-- Doctors record an expected return date in after-visit advice instead of booking appointment slots directly.
ALTER TABLE examinations
    ADD COLUMN IF NOT EXISTS follow_up_date DATE;
