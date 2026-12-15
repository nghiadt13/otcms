package fu.fa26.sep490.g58.otcms_be.billing.repository;

import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceItemJpaEntity;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InvoiceItemRepository extends JpaRepository<InvoiceItemJpaEntity, InvoiceItemJpaEntity.Key> {
    List<InvoiceItemJpaEntity> findAllByInvoiceIdOrderByLineNumber(UUID invoiceId);
    List<InvoiceItemJpaEntity> findAllByInvoiceIdIn(Collection<UUID> invoiceIds);
    @org.springframework.data.jpa.repository.Query("select i from InvoiceItemJpaEntity i where i.id in :ids order by i.invoiceId, i.lineNumber")
    List<InvoiceItemJpaEntity> findAllByItemIds(@Param("ids") java.util.Collection<UUID> ids);
    Optional<InvoiceItemJpaEntity> findFirstById(UUID id);
    /** The fee item of one service order (uk_invoice_items_service_order: at most one). */
    Optional<InvoiceItemJpaEntity> findFirstByServiceOrderId(UUID serviceOrderId);
    /** Items a payment settled (the receipt lines). */
    List<InvoiceItemJpaEntity> findAllByPaymentAttemptIdOrderByInvoiceIdAscLineNumberAsc(UUID paymentAttemptId);

    /**
     * Locks every item of one invoice (SELECT ... FOR UPDATE) in line order. Call it only after the invoice row is
     * locked: the lock order is always invoice, then items, then attempts.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from InvoiceItemJpaEntity i where i.invoiceId = :invoiceId order by i.lineNumber")
    List<InvoiceItemJpaEntity> lockAllByInvoice(@Param("invoiceId") UUID invoiceId);

    /** A paid item that still stands: CONFIRMED attempt, not void, no refund asked or done. */
    @Query("select count(i) > 0 from InvoiceItemJpaEntity i, PaymentAttemptJpaEntity a where a.id = i.paymentAttemptId"
            + " and i.serviceOrderId = :serviceOrderId and i.voidedAt is null and i.refundStatus is null"
            + " and a.status = fu.fa26.sep490.g58.otcms_be.billing.model.PaymentAttemptStatus.CONFIRMED")
    boolean existsPaidItemOfServiceOrder(@Param("serviceOrderId") UUID serviceOrderId);

    /** Auto-confirms refunded items whose patient did not respond within the 72-hour receipt window. */
    @org.springframework.data.jpa.repository.Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update InvoiceItemJpaEntity i
            set i.refundReceiptStatus = 'RECEIVED', i.refundReceiptAt = :now
            where i.refundStatus = 'REFUNDED'
              and i.refundMethod is not null
              and i.refundReceiptStatus is null
              and i.refundedAt is not null
              and i.refundedAt <= :cutoff
            """)
    int autoConfirmExpiredRefundReceipts(@Param("cutoff") java.time.Instant cutoff,
            @Param("now") java.time.Instant now);
}
