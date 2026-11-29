package fu.fa26.sep490.g58.otcms_be.clinical.service;

import java.util.UUID;

/** Billing action required when a doctor cancels a clinical order that has no result yet (BR-53 (2)(3)). */
public interface ClinicalOrderCancellationBillingPort {
    /** An unpaid fee is voided; a paid fee becomes REFUND_PENDING whatever the reason. Joins the caller's transaction. */
    void settleCancelledOrder(UUID orderId, String reason);
}
