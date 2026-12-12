package fu.fa26.sep490.g58.otcms_be.billing.service;

import java.util.UUID;

/**
 * Email OTP that a patient must enter before a bank account is accepted for a refund transfer. The code goes to the
 * patient's own account email. Failures are {@code BillingException} with code RATE_LIMIT_EXCEEDED,
 * EMAIL_DELIVERY_UNAVAILABLE or REFUND_OTP_INVALID.
 */
public interface RefundBankVerificationService {
    /** Sends a new code (replacing any earlier one) and returns the masked recipient address. */
    String issue(UUID accountId);

    /**
     * Uses the current code. A wrong code counts as a failed attempt even though the caller's work is rolled back;
     * after five wrong codes the code is locked and a new one must be sent.
     */
    void consume(UUID accountId, String code);
}
