-- V161 was applied with a pending-only refund request index. Keep that migration
-- immutable and widen the invariant in a new migration after checking existing data.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM admin_requests
        WHERE request_type = 'REFUND_APPROVAL'
          AND status IN ('PENDING', 'APPROVED')
        GROUP BY invoice_item_id
        HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Cannot enforce one active refund request per invoice item while duplicates exist';
    END IF;
END $$;

DROP INDEX IF EXISTS uk_admin_requests_pending_refund_item;

CREATE UNIQUE INDEX uk_admin_requests_active_refund_item
    ON admin_requests (invoice_item_id)
    WHERE request_type = 'REFUND_APPROVAL' AND status IN ('PENDING', 'APPROVED');
