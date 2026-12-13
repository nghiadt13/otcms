-- An administrator answers a patient's "I did not receive the refund" report. The dispute is open while the receipt
-- is NOT_RECEIVED and no resolution is recorded. Two outcomes:
--   VERIFIED_SENT  the money was checked as sent (bank statement / counter staff); the receipt stays NOT_RECEIVED.
--   RETRANSFERRED  the money was transferred again (bank transfer only); the receipt is reset so the patient confirms again.
-- Answering again with NOT_RECEIVED clears the resolution, which reopens the dispute.
ALTER TABLE invoice_items
    ADD COLUMN refund_dispute_resolution varchar(16),
    ADD COLUMN refund_dispute_resolved_at timestamptz,
    ADD COLUMN refund_dispute_resolved_by_account_id uuid REFERENCES accounts (id),
    ADD COLUMN refund_dispute_note text,
    ADD CONSTRAINT ck_invoice_items_refund_dispute CHECK (
        (refund_dispute_resolution IS NULL AND refund_dispute_resolved_at IS NULL
            AND refund_dispute_resolved_by_account_id IS NULL AND refund_dispute_note IS NULL)
        OR (refund_dispute_resolution IN ('VERIFIED_SENT', 'RETRANSFERRED') AND refund_dispute_resolved_at IS NOT NULL
            AND refund_dispute_resolved_by_account_id IS NOT NULL AND refund_dispute_note IS NOT NULL
            AND refund_status = 'REFUNDED'
            AND (refund_dispute_resolution = 'VERIFIED_SENT' OR refund_method = 'BANK_TRANSFER')));
