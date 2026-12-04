-- One workflow table for typed requests sent to an administrator.
-- Refund outcomes remain on invoice_items; this table owns request/review state only.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM invoice_items
        WHERE refund_requested_at IS NOT NULL
          AND refund_requested_by_account_id IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot backfill refund requests without a requester account';
    END IF;

    IF EXISTS (
        SELECT 1 FROM invoice_items
        WHERE refund_requested_at IS NOT NULL
          AND refund_status NOT IN ('REFUND_PENDING', 'REFUNDED')
    ) THEN
        RAISE EXCEPTION 'Cannot backfill refund request with an unsupported refund status';
    END IF;

    IF EXISTS (
        SELECT 1 FROM invoice_items
        WHERE refund_requested_at IS NOT NULL
          AND refund_status = 'REFUNDED'
          AND (refunded_at IS NULL OR refunded_by_account_id IS NULL)
    ) THEN
        RAISE EXCEPTION 'Cannot backfill approved refund request without refund completion evidence';
    END IF;
END $$;

CREATE TABLE admin_requests (
    id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    request_type             varchar(32) NOT NULL,
    requested_by_account_id  uuid        NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
    status                   varchar(16) NOT NULL DEFAULT 'PENDING',
    request_note             text,
    invoice_item_id          uuid        REFERENCES invoice_items(id) ON DELETE RESTRICT,
    staff_profile_id         uuid        REFERENCES staff_profiles(id) ON DELETE RESTRICT,
    starts_at                timestamptz,
    ends_at                  timestamptz,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now(),
    resolved_by_account_id   uuid        REFERENCES accounts(id) ON DELETE RESTRICT,
    resolved_at              timestamptz,
    resolution_note          text,
    version                  bigint      NOT NULL DEFAULT 0,
    CONSTRAINT ck_admin_requests_type CHECK (request_type IN ('REFUND_APPROVAL', 'SHIFT_UNAVAILABILITY')),
    CONSTRAINT ck_admin_requests_status CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
    CONSTRAINT ck_admin_requests_target_shape CHECK (
        (request_type = 'REFUND_APPROVAL'
            AND invoice_item_id IS NOT NULL
            AND staff_profile_id IS NULL AND starts_at IS NULL AND ends_at IS NULL)
        OR
        (request_type = 'SHIFT_UNAVAILABILITY'
            AND invoice_item_id IS NULL
            AND staff_profile_id IS NOT NULL AND starts_at IS NOT NULL AND ends_at IS NOT NULL
            AND ends_at > starts_at
            AND length(btrim(coalesce(request_note, ''))) BETWEEN 1 AND 1000)
    ),
    CONSTRAINT ck_admin_requests_resolution CHECK (
        (status = 'PENDING' AND resolved_by_account_id IS NULL AND resolved_at IS NULL)
        OR
        (status <> 'PENDING' AND resolved_by_account_id IS NOT NULL AND resolved_at IS NOT NULL)
    ),
    CONSTRAINT ck_admin_requests_version CHECK (version >= 0)
);

CREATE INDEX ix_admin_requests_status_created
    ON admin_requests (request_type, status, created_at DESC, id);
CREATE INDEX ix_admin_requests_requester_created
    ON admin_requests (requested_by_account_id, created_at DESC, id);
CREATE INDEX ix_admin_requests_invoice_item
    ON admin_requests (invoice_item_id, created_at DESC, id)
    WHERE request_type = 'REFUND_APPROVAL';
CREATE INDEX ix_admin_requests_staff_interval
    ON admin_requests (staff_profile_id, starts_at, ends_at)
    WHERE request_type = 'SHIFT_UNAVAILABILITY';
CREATE UNIQUE INDEX uk_admin_requests_pending_refund_item
    ON admin_requests (invoice_item_id)
    WHERE request_type = 'REFUND_APPROVAL' AND status = 'PENDING';
ALTER TABLE admin_requests
    ADD CONSTRAINT ex_admin_requests_active_staff_interval
    EXCLUDE USING gist (staff_profile_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
    WHERE (request_type = 'SHIFT_UNAVAILABILITY' AND status IN ('PENDING', 'APPROVED'));

-- Preserve each refund request's current state before the application switches to this table.
-- Previously completed requests are copied as APPROVED; unresolved requests stay PENDING.
INSERT INTO admin_requests (
    request_type, requested_by_account_id, status, request_note, invoice_item_id,
    created_at, updated_at, resolved_by_account_id, resolved_at, resolution_note
)
SELECT 'REFUND_APPROVAL', item.refund_requested_by_account_id,
       CASE WHEN item.refund_status = 'REFUNDED' THEN 'APPROVED' ELSE 'PENDING' END,
       item.refund_request_note, item.id, item.refund_requested_at, item.refund_requested_at,
       CASE WHEN item.refund_status = 'REFUNDED' THEN item.refunded_by_account_id ELSE NULL END,
       CASE WHEN item.refund_status = 'REFUNDED' THEN item.refunded_at ELSE NULL END,
       CASE WHEN item.refund_status = 'REFUNDED' THEN item.refund_note ELSE NULL END
FROM invoice_items item
WHERE item.refund_requested_at IS NOT NULL;
