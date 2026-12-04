-- Add request links to the existing notification inbox; no table or notification data is recreated.
ALTER TABLE notifications
    DROP CONSTRAINT ck_notifications_related_kind;

ALTER TABLE notifications
    ADD CONSTRAINT ck_notifications_related_kind CHECK (
        related_kind IN ('APPOINTMENT', 'VISIT', 'VISIT_RESULT', 'PAYMENT', 'REVIEW', 'SHIFT_REQUEST', 'REFUND_REQUEST')
    );
