-- How the patient receives an owed refund: at the clinic counter on a chosen day, or by bank transfer to an account
-- the patient verified with an email OTP. Null means the counter (refunds recorded before methods existed).
-- The patient also says whether a bank transfer actually arrived (RECEIVED / NOT_RECEIVED).
ALTER TABLE invoice_items
    ADD COLUMN refund_method varchar(16),
    ADD COLUMN refund_pickup_date date,
    ADD COLUMN refund_bank_bin varchar(8),
    ADD COLUMN refund_bank_account_number varchar(32),
    ADD COLUMN refund_bank_account_name varchar(100),
    ADD COLUMN refund_receipt_status varchar(16),
    ADD COLUMN refund_receipt_at timestamptz,
    ADD CONSTRAINT ck_invoice_items_refund_method CHECK (refund_method IS NULL OR refund_method IN ('COUNTER', 'BANK_TRANSFER')),
    ADD CONSTRAINT ck_invoice_items_refund_method_details CHECK (
        refund_method IS NULL
        OR (refund_method = 'COUNTER' AND refund_pickup_date IS NOT NULL
            AND refund_bank_bin IS NULL AND refund_bank_account_number IS NULL AND refund_bank_account_name IS NULL)
        OR (refund_method = 'BANK_TRANSFER' AND refund_pickup_date IS NULL
            AND refund_bank_bin IS NOT NULL AND refund_bank_account_number IS NOT NULL AND refund_bank_account_name IS NOT NULL)),
    ADD CONSTRAINT ck_invoice_items_refund_method_owed CHECK (refund_method IS NULL OR refund_status IS NOT NULL),
    ADD CONSTRAINT ck_invoice_items_refund_receipt CHECK (
        (refund_receipt_status IS NULL AND refund_receipt_at IS NULL)
        OR (refund_receipt_status IN ('RECEIVED', 'NOT_RECEIVED') AND refund_receipt_at IS NOT NULL
            AND refund_method = 'BANK_TRANSFER' AND refund_status = 'REFUNDED'));

-- One-time code proving the patient controls the account email before a bank account is accepted for a refund.
ALTER TABLE verification_codes DROP CONSTRAINT ck_verification_codes_purpose;
ALTER TABLE verification_codes ADD CONSTRAINT ck_verification_codes_purpose
    CHECK (purpose IN ('EMAIL_VERIFY', 'EMAIL_CHANGE', 'PASSWORD_RESET', 'CARE_LINK', 'DEPENDENT_ADD', 'REFUND_BANK'));
