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
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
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
    private final AdminRequestService adminRequests = mock(AdminRequestService.class);
    private final AuditLogWriter audit = mock(AuditLogWriter.class);
    private final InvoiceJpaEntity invoice = mock(InvoiceJpaEntity.class);
    private final InvoiceItemJpaEntity item = mock(InvoiceItemJpaEntity.class);
    private final InvoiceItemSnapshot snapshot = mock(InvoiceItemSnapshot.class);
    private final BillingRefundServiceImpl service = new BillingRefundServiceImpl(items,
            mock(InvoiceRepository.class), settlement, reads, adminRequests, identities, audit, mock(NotificationPublisher.class),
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
        when(reads.requestedRefunds(eq(InvoiceItemStatus.REFUND_PENDING_VALUE), anyCollection(), anyBoolean(), any(PageRequest.class)))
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
        AdminRequestView request = refundRequest(AdminRequestStatus.PENDING, receptionist.accountId());
        when(adminRequests.create(any(AdminRequestDraft.class))).thenReturn(request);
        service.requestRefundApproval(itemId, "Patient is at the desk", receptionist);
        verify(adminRequests).create(argThat(draft -> draft.type() == AdminRequestType.REFUND_APPROVAL
                && itemId.equals(draft.invoiceItemId()) && receptionist.accountId().equals(draft.requestedByAccountId())
                && "Patient is at the desk".equals(draft.requestNote())));
        verify(item, never()).confirmRefund(any(), any(), any());
        verify(audit).recordIfAbsent(argThat(entry -> "REFUND_REQUESTED".equals(entry.action())));
    }

    @Test
    void aRequestAlreadyWaitingCannotBeSentAgain() {
        stubOwedItem();
        when(adminRequests.pendingRefundApproval(itemId)).thenReturn(Optional.of(refundRequest(
                AdminRequestStatus.PENDING, UUID.randomUUID())));
        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> service.requestRefundApproval(itemId, null, staff(AccountRole.RECEPTIONIST))).code());
        verify(adminRequests, never()).create(any());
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
        UUID requesterId = UUID.randomUUID();
        AdminRequestView pending = refundRequest(AdminRequestStatus.PENDING, requesterId);
        var admin = staff(AccountRole.ADMIN);
        when(adminRequests.pendingRefundApproval(itemId)).thenReturn(Optional.of(pending));
        when(adminRequests.resolve(eq(pending.id()), eq(pending.version()), eq(AdminRequestStatus.REJECTED),
                eq(admin.accountId()), eq("Not a clinic fault"), any(Instant.class)))
                .thenReturn(rejectedRequest(pending, requesterId, admin.accountId()));
        service.rejectRefundRequest(itemId, "Not a clinic fault", admin);
        verify(adminRequests).resolve(any(), anyLong(), eq(AdminRequestStatus.REJECTED), any(), eq("Not a clinic fault"), any());
        verify(item, never()).clearRefundRequest();
        verify(item, never()).confirmRefund(any(), any(), any());
        verify(audit).recordIfAbsent(argThat(entry -> "REFUND_REJECTED".equals(entry.action())));
    }

    @Test
    void rejectionAuditStillNamesTheRequesterItRefuses() {
        stubOwedItem();
        UUID requesterId = UUID.randomUUID();
        AdminRequestView pending = refundRequest(AdminRequestStatus.PENDING, requesterId);
        var admin = staff(AccountRole.ADMIN);
        when(adminRequests.pendingRefundApproval(itemId)).thenReturn(Optional.of(pending));
        when(adminRequests.resolve(eq(pending.id()), eq(pending.version()), eq(AdminRequestStatus.REJECTED),
                eq(admin.accountId()), eq("Not a clinic fault"), any(Instant.class)))
                .thenReturn(rejectedRequest(pending, requesterId, admin.accountId()));
        service.rejectRefundRequest(itemId, "Not a clinic fault", admin);
        var entry = ArgumentCaptor.forClass(AuditEntry.class);
        verify(audit).recordIfAbsent(entry.capture());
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
        verify(adminRequests, never()).resolve(any(), anyLong(), any(), any(), any(), any());
    }

    private void stubOwedItem() {
        stubLockedItem(InvoiceItemStatus.REFUND_PENDING);
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUND_PENDING_VALUE);
        when(item.getUnitPriceSnapshot()).thenReturn(BigDecimal.TEN);
        when(item.getQuantity()).thenReturn(1);
        when(invoice.getInvoiceNumber()).thenReturn("INV-1");
        when(invoice.getPatientProfileId()).thenReturn(patientId);
    }

    private AdminRequestView refundRequest(AdminRequestStatus status, UUID requesterId) {
        return new AdminRequestView(UUID.randomUUID(), AdminRequestType.REFUND_APPROVAL, requesterId, status,
                "request note", itemId, null, null, null, NOW, null, null, null, 0);
    }

    private AdminRequestView rejectedRequest(AdminRequestView pending, UUID requesterId, UUID adminId) {
        return new AdminRequestView(pending.id(), pending.type(), requesterId, AdminRequestStatus.REJECTED,
                pending.requestNote(), itemId, null, null, null, pending.createdAt(), adminId, NOW,
                "Not a clinic fault", pending.version() + 1);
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
