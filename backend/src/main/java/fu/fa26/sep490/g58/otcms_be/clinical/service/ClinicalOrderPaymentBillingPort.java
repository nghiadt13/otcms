package fu.fa26.sep490.g58.otcms_be.clinical.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.util.UUID;

/** Port from clinical to billing for cancelling an open doctor-room QR before routing a visit to cash reception. */
public interface ClinicalOrderPaymentBillingPort {
    /**
     * Cancels any active pending clinical-visit PayOS QR attempt.
     * Returns {@code true} if PayOS confirmed payment during cancellation/reconciliation.
     */
    boolean cancelActiveVisitQrIfPresent(UUID visitId, AuthenticatedAccount actor);
}
