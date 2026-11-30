package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.model.InvoiceItemStatus;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceItemJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.repository.BillingReadRepository;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceItemRepository;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceRepository;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientClinicalIdentityQueryService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.PlatformTransactionManager;

/** BR-53 and UC56 AF2: a service order's fee is refunded when paid and voided when not; the counter staff confirm. */
class BillingRefundServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-11-29T02:00:00Z");
    private final UUID orderId = UUID.randomUUID(), itemId = UUID.randomUUID(), invoiceId = UUID.randomUUID(),
            patientId = UUID.randomUUID();
    private final InvoiceItemRepository items = mock(InvoiceItemRepository.class);
    private final InvoiceSettlementSupport settlement = mock(InvoiceSettlementSupport.class);
    private final BillingReadRepository reads = mock(BillingReadRepository.class);
    private final PatientClinicalIdentityQueryService identities = mock(PatientClinicalIdentityQueryService.class);
    private final AuditLogWriter audit = mock(AuditLogWriter.class);
    private final InvoiceJpaEntity invoice = mock(InvoiceJpaEntity.class);
    private final InvoiceItemJpaEntity item = mock(InvoiceItemJpaEntity.class);
    private final InvoiceItemSnapshot snapshot = mock(InvoiceItemSnapshot.class);
    private final BillingRefundServiceImpl service = new BillingRefundServiceImpl(items,
            mock(InvoiceRepository.class), settlement, reads, identities, audit, mock(NotificationPublisher.class),
            mock(PlatformTransactionManager.class), Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void paidServiceOrderFeeBecomesRefundPendingWithoutVoiding() {
        stubLockedItem(InvoiceItemStatus.PAID);
        service.requestRefundForServiceOrder(orderId, "Patient declined");
        verify(item).requestRefund("Patient declined");
        verify(item, never()).markVoided(any());
        verify(settlement, never()).settleByItems(any(), any(), any());
    }

    @Test
    void unpaidServiceOrderFeeIsVoidedAndTheInvoiceSettled() {
        stubLockedItem(InvoiceItemStatus.PENDING);
        service.requestRefundForServiceOrder(orderId, "Patient declined");
        verify(item).markVoided(NOW);
        verify(item, never()).requestRefund(any());
        verify(settlement).settleByItems(eq(invoice), eq(snapshot), isNull());
    }

    @Test
    void receptionistListsPendingRefundsButDoctorIsRefused() {
        when(reads.refunds(eq(InvoiceItemStatus.REFUND_PENDING_VALUE), any(PageRequest.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));
        var page = service.listRefunds(staff(AccountRole.RECEPTIONIST), "PENDING", 0, 20);
        assertEquals(0, page.totalItems());
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.listRefunds(staff(AccountRole.DOCTOR), "PENDING", 0, 20)).code());
    }

    @Test
    void adminApprovesTheRefundAndTheApprovingAccountIsAudited() {
        stubOwedItem();
        var admin = staff(AccountRole.ADMIN);
        var refund = service.confirmRefund(itemId, "Paid back in cash at the desk", admin);
        verify(item).confirmRefund(NOW, admin.accountId(), "Paid back in cash at the desk");
        verify(audit).record(any());
        assertEquals(0, BigDecimal.TEN.compareTo(refund.amount()));
    }

    @Test
    void receptionistCannotConfirmARefundOnlyRequestIt() {
        stubOwedItem();
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.confirmRefund(itemId, null, staff(AccountRole.RECEPTIONIST))).code());
        verify(item, never()).confirmRefund(any(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test
    void doctorCannotConfirmARefund() {
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.confirmRefund(itemId, null, staff(AccountRole.DOCTOR))).code());
        verify(item, never()).confirmRefund(any(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test
    void receptionistRequestsApprovalOfAnOwedRefundAndTheRequestIsAudited() {
        stubOwedItem();
        var receptionist = staff(AccountRole.RECEPTIONIST);
        service.requestRefundApproval(itemId, "Patient is at the desk", receptionist);
        verify(item).markRefundRequested(NOW, receptionist.accountId(), "Patient is at the desk");
        verify(item, never()).confirmRefund(any(), any(), any());
        verify(audit).record(argThat(entry -> "REFUND_REQUESTED".equals(entry.action())));
    }

    @Test
    void aRequestAlreadyWaitingCannotBeSentAgain() {
        stubOwedItem();
        when(item.getRefundRequestedAt()).thenReturn(NOW);
        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> service.requestRefundApproval(itemId, null, staff(AccountRole.RECEPTIONIST))).code());
        verify(item, never()).markRefundRequested(any(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test
    void onlyTheReceptionistSendsTheRequest() {
        stubOwedItem();
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.requestRefundApproval(itemId, null, staff(AccountRole.ADMIN))).code());
        verify(item, never()).markRefundRequested(any(), any(), any());
    }

    @Test
    void adminRejectsAWaitingRequestWithAReasonAndTheItemIsOwedAgain() {
        stubOwedItem();
        when(item.getRefundRequestedAt()).thenReturn(NOW);
        service.rejectRefundRequest(itemId, "Not a clinic fault", staff(AccountRole.ADMIN));
        verify(item).clearRefundRequest();
        verify(item, never()).confirmRefund(any(), any(), any());
        verify(audit).record(argThat(entry -> "REFUND_REJECTED".equals(entry.action())));
    }

    @Test
    void rejectionAuditStillNamesTheRequesterItRefuses() {
        stubOwedItem();
        when(item.getRefundRequestedAt()).thenReturn(NOW);
        UUID requesterId = UUID.randomUUID();
        var requester = new AtomicReference<>(requesterId);
        when(item.getRefundRequestedByAccountId()).thenAnswer(call -> requester.get());
        // The entity drops the request when it is cleared; the audit row has to be written while it still names the requester.
        doAnswer(call -> {
            requester.set(null);
            return null;
        }).when(item).clearRefundRequest();
        service.rejectRefundRequest(itemId, "Not a clinic fault", staff(AccountRole.ADMIN));
        var entry = ArgumentCaptor.forClass(AuditEntry.class);
        verify(audit).record(entry.capture());
        assertEquals("REFUND_REJECTED", entry.getValue().action());
        assertEquals(requesterId.toString(), entry.getValue().metadata().get("requestedByAccountId"));
    }

    @Test
    void rejectingNeedsAWaitingRequestAndAnApproverRole() {
        stubOwedItem();
        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> service.rejectRefundRequest(itemId, "No", staff(AccountRole.ADMIN))).code());
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.rejectRefundRequest(itemId, "No", staff(AccountRole.RECEPTIONIST))).code());
        verify(item, never()).clearRefundRequest();
    }

    private void stubOwedItem() {
        stubLockedItem(InvoiceItemStatus.REFUND_PENDING);
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUND_PENDING_VALUE);
        when(item.getUnitPriceSnapshot()).thenReturn(BigDecimal.TEN);
        when(item.getQuantity()).thenReturn(1);
        when(invoice.getInvoiceNumber()).thenReturn("INV-1");
        when(invoice.getPatientProfileId()).thenReturn(patientId);
    }

    private void stubLockedItem(InvoiceItemStatus status) {
        when(items.findFirstByServiceOrderId(orderId)).thenReturn(Optional.of(item));
        when(items.findFirstById(itemId)).thenReturn(Optional.of(item));
        when(item.getId()).thenReturn(itemId);
        when(item.getInvoiceId()).thenReturn(invoiceId);
        when(invoice.getId()).thenReturn(invoiceId);
        when(settlement.lockInvoiceFresh(invoiceId)).thenReturn(Optional.of(invoice));
        when(settlement.lockItems(eq(invoiceId), any(Instant.class))).thenReturn(snapshot);
        when(snapshot.items()).thenReturn(List.of(item));
        when(snapshot.status(item)).thenReturn(status);
    }

    private static AuthenticatedAccount staff(AccountRole role) {
        return new AuthenticatedAccount(UUID.randomUUID(), role, UUID.randomUUID());
    }
}
