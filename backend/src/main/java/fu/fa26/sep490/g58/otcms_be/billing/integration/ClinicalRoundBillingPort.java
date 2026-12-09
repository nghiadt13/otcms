package fu.fa26.sep490.g58.otcms_be.billing.integration;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** Clinical owns patient identity, effective orders and immutable prices. Joins Billing transactions. */
public interface ClinicalRoundBillingPort {
    ClinicalRoundBillingSource requirePayableRound(UUID roundId);
    void markRoundPaid(UUID roundId);
    /** Current unpaid orders of one visit, used to build a single itemized payment at reception. */
    List<VisitUnpaidOrder> findUnpaidOrders(UUID visitId);
    /** All ordering rounds of one visit, including rounds whose orders were later cancelled. */
    List<UUID> findRoundIdsByVisit(UUID visitId);
    /** Resolves the owning visitId of an ordering round (clinical round invoices carry roundId rather than visitId). */
    default java.util.Optional<UUID> findVisitIdByRoundId(UUID roundId) {
        return java.util.Optional.empty();
    }
    /** Verifies that the signed-in doctor is currently authorized to manage orders/QR for this visit. */
    default void requireDoctorVisitAccess(UUID visitId, AuthenticatedAccount actor) { }
    record ClinicalRoundBillingSource(UUID roundId, UUID visitId, UUID patientId, List<PayableOrder> orders) { }
    record PayableOrder(UUID orderId, UUID serviceId, String serviceNameSnapshot, BigDecimal priceSnapshot) { }
    record VisitUnpaidOrder(UUID orderId, UUID roundId, int roundNumber, UUID patientId, UUID serviceId,
            String serviceNameSnapshot, String serviceType, BigDecimal priceSnapshot) { }
}
