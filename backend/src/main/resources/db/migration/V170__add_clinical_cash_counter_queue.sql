ALTER TABLE service_order_rounds
    ADD COLUMN IF NOT EXISTS cash_counter_queued_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS cash_counter_queued_by UUID NULL;

CREATE INDEX IF NOT EXISTS idx_service_order_rounds_cash_counter_queued
    ON service_order_rounds (cash_counter_queued_at)
    WHERE cash_counter_queued_at IS NOT NULL;
