ALTER TABLE payment_attempts
    ADD COLUMN allocation_scope VARCHAR(20) NOT NULL DEFAULT 'INVOICE',
    ADD CONSTRAINT ck_payment_attempt_allocation_scope
        CHECK (allocation_scope IN ('INVOICE', 'CLINICAL_VISIT'));
