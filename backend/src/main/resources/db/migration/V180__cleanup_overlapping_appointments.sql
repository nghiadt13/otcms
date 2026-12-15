-- Release any overlapping active appointments created while V179 was active,
-- keeping the highest-priority / earliest booking per doctor and time range.
-- Split into its own migration so triggers commit before V181 alters the table.
UPDATE appointments a
SET status = CASE WHEN a.status = 'AWAITING_PAYMENT' THEN 'PAYMENT_EXPIRED' ELSE 'CANCELLED' END,
    updated_at = now()
WHERE a.status IN ('AWAITING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED')
  AND EXISTS (
      SELECT 1
      FROM appointments b
      WHERE b.id <> a.id
        AND b.doctor_profile_id = a.doctor_profile_id
        AND b.status IN ('AWAITING_PAYMENT', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED')
        AND tstzrange(b.start_time, b.occupied_until, '[)') && tstzrange(a.start_time, a.occupied_until, '[)')
        AND (
            (CASE b.status
                WHEN 'COMPLETED' THEN 1
                WHEN 'IN_PROGRESS' THEN 2
                WHEN 'CHECKED_IN' THEN 3
                WHEN 'CONFIRMED' THEN 4
                ELSE 5
            END, b.created_at, b.id)
            <
            (CASE a.status
                WHEN 'COMPLETED' THEN 1
                WHEN 'IN_PROGRESS' THEN 2
                WHEN 'CHECKED_IN' THEN 3
                WHEN 'CONFIRMED' THEN 4
                ELSE 5
            END, a.created_at, a.id)
        )
  );
