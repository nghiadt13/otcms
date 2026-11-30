-- A receptionist asks the admin to approve a refund before it is paid back. The item stays REFUND_PENDING;
-- these columns say who asked, when and why. They are kept after approval as the trace of the request.
ALTER TABLE invoice_items
    ADD COLUMN refund_requested_at timestamptz,
    ADD COLUMN refund_requested_by_account_id uuid REFERENCES accounts(id),
    ADD COLUMN refund_request_note text,
    ADD CONSTRAINT ck_invoice_items_refund_request CHECK (refund_requested_at IS NULL OR refund_status IS NOT NULL);
