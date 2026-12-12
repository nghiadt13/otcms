package fu.fa26.sep490.g58.otcms_be.billing.service;

import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.CounterPaymentRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.PaymentAttemptRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.response.PaymentAttemptResponse;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentService {
    PaymentAttemptResponse recordCounterPayment(UUID invoiceId, CounterPaymentRequest request,
            AuthenticatedAccount actor, String idempotencyKey);
    PaymentAttemptResponse recordClinicalVisitCounterPayment(UUID visitId, List<UUID> itemIds,
            AuthenticatedAccount actor, String idempotencyKey);
    PaymentAttemptResponse createClinicalVisitCounterQrAttempt(UUID visitId, List<UUID> itemIds,
            AuthenticatedAccount actor, String idempotencyKey);
    /** Opens a PayOS checkout for the requested items (all payable items when {@code request} names none). */
    PaymentAttemptResponse createOnlineAttempt(UUID invoiceId, PaymentAttemptRequest request,
            AuthenticatedAccount actor, String idempotencyKey);
    /** Patient checkout for every payable item of the invoice. */
    default PaymentAttemptResponse createOnlineAttempt(UUID invoiceId, AuthenticatedAccount actor, String idempotencyKey) {
        return createOnlineAttempt(invoiceId, null, actor, idempotencyKey);
    }
    PaymentAttemptResponse getAttempt(UUID attemptId, AuthenticatedAccount actor);
    Optional<PaymentAttemptResponse> findActivePendingAttempt(UUID invoiceId, AuthenticatedAccount actor);
    void handleVerifiedGatewayEvent(PaymentGateway.VerifiedGatewayEvent event);
    void recordRejectedGatewayEvent(String provider, Object payload);
    PaymentAttemptResponse reconcile(UUID attemptId, AuthenticatedAccount actor);
    PaymentAttemptResponse cancelCounterQr(UUID attemptId, AuthenticatedAccount actor);
    /**
     * RECEPTIONIST, or the PATIENT who owns the invoice. Releases the pending PayOS checkout (so the fee can be
     * collected at the counter, or after the patient cancelled on PayOS): cancelled at PayOS when unpaid, recorded
     * as paid when PayOS says it was paid. Not ONLINE is MSG-49.
     */
    PaymentAttemptResponse cancelOnlineAttemptForCounter(UUID attemptId, AuthenticatedAccount actor);
    /**
     * Cancels any active pending clinical-visit QR attempt before queueing for cash at reception.
     * Returns {@code true} if the attempt was actually paid at PayOS during cancellation/reconciliation.
     */
    default boolean cancelActiveClinicalVisitQrIfPresent(UUID visitId, AuthenticatedAccount actor) {
        return false;
    }
    /**
     * Internal (no controller): applies a provider status that the caller queried outside any transaction, under
     * the invoice lock. A PAID status for a VOID invoice is flagged RECONCILIATION_REQUIRED, never applied.
     */
    PaymentAttemptResponse applyProviderStatus(UUID attemptId, PaymentGateway.GatewayPaymentStatus providerStatus);
}
