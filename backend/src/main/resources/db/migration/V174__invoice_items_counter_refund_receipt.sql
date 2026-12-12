-- The patient also confirms (or disputes) a refund paid at the counter, not only a bank transfer, so the clinic keeps
-- the patient's own word next to the staff member who recorded the payout.
ALTER TABLE invoice_items DROP CONSTRAINT ck_invoice_items_refund_receipt;
ALTER TABLE invoice_items ADD CONSTRAINT ck_invoice_items_refund_receipt CHECK (
    (refund_receipt_status IS NULL AND refund_receipt_at IS NULL)
    OR (refund_receipt_status IN ('RECEIVED', 'NOT_RECEIVED') AND refund_receipt_at IS NOT NULL
        AND refund_method IN ('COUNTER', 'BANK_TRANSFER') AND refund_status = 'REFUNDED'));

-- Reception lists the counter refunds due on a given day.
CREATE INDEX ix_invoice_items_refund_pickup_date ON invoice_items (refund_pickup_date)
    WHERE refund_pickup_date IS NOT NULL;
