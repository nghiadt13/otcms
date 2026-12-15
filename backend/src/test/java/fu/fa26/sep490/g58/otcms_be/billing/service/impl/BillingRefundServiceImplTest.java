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
    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final NotificationPublisher notifications = mock(NotificationPublisher.class);
    private final BillingRefundServiceImpl service = new BillingRefundServiceImpl(items,
            invoices, settlement, reads, adminRequests, identities, audit, notifications,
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
        when(reads.requestedRefunds(eq(InvoiceItemStatus.REFUND_PENDING_VALUE), isNull(), isNull(), anyCollection(), anyBoolean(), any(PageRequest.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));
        var page = service.listRefunds(staff(AccountRole.RECEPTIONIST), "PENDING", 0, 20);
        assertEquals(0, page.totalItems());
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.listRefunds(staff(AccountRole.DOCTOR), "PENDING", 0, 20)).code());
    }

    @Test
    void refundsCanBeListedByMethodAndAnUnknownMethodIsRefused() {
        when(reads.requestedRefunds(eq(InvoiceItemStatus.REFUNDED_VALUE), eq("BANK_TRANSFER"), isNull(), anyCollection(), anyBoolean(),
                any(PageRequest.class))).thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));
        service.listRefunds(staff(AccountRole.ADMIN), "REFUNDED", "BANK_TRANSFER", 0, 20);
        verify(reads).requestedRefunds(eq(InvoiceItemStatus.REFUNDED_VALUE), eq("BANK_TRANSFER"), isNull(), anyCollection(),
                anyBoolean(), any(PageRequest.class));
        assertEquals("MSG-54", assertThrows(BillingException.class,
                () -> service.listRefunds(staff(AccountRole.ADMIN), "PENDING", "CASH", 0, 20)).code());
    }

    @Test
    void receptionListsTheCounterRefundsDueOnAGivenDay() {
        var day = java.time.LocalDate.parse("2026-12-14");
        when(reads.requestedRefunds(eq(InvoiceItemStatus.REFUND_PENDING_VALUE), eq("COUNTER"), eq(day), anyCollection(),
                anyBoolean(), any(PageRequest.class))).thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 20), 0));
        service.listRefunds(staff(AccountRole.RECEPTIONIST), "PENDING", "COUNTER", day, 0, 20);
        verify(reads).requestedRefunds(eq(InvoiceItemStatus.REFUND_PENDING_VALUE), eq("COUNTER"), eq(day), anyCollection(),
                anyBoolean(), any(PageRequest.class));
    }

    @Test
    void receptionistHandsOverACounterRefundAndIsRecordedAsTheOneWhoPaid() {
        stubOwedItem();
        UUID appointmentId = UUID.randomUUID();
        when(invoice.getAppointmentId()).thenReturn(appointmentId);
        when(item.getRefundMethod()).thenReturn("COUNTER");
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUND_PENDING_VALUE, InvoiceItemStatus.REFUNDED_VALUE);
        var receptionist = staff(AccountRole.RECEPTIONIST);
        AdminRequestView pending = refundRequest(AdminRequestStatus.PENDING, receptionist.accountId());
        when(adminRequests.pendingRefundApproval(itemId)).thenReturn(Optional.of(pending));
        when(adminRequests.resolve(any(), anyLong(), any(), any(), any(), any())).thenReturn(pending);

        service.handOverCounterRefund(itemId, " Đã đối chiếu CCCD ", receptionist);

        verify(item).confirmRefund(NOW, receptionist.accountId(), "Đã đối chiếu CCCD");
        verify(adminRequests).resolve(eq(pending.id()), eq(pending.version()), eq(AdminRequestStatus.WITHDRAWN),
                eq(receptionist.accountId()), eq("Đã đối chiếu CCCD"), eq(NOW));
        var entry = ArgumentCaptor.forClass(AuditEntry.class);
        verify(audit).recordIfAbsent(entry.capture());
        assertEquals("REFUND_HANDED_OVER", entry.getValue().action());
        assertEquals(receptionist.accountId(), entry.getValue().actorAccountId());
        assertEquals("Đã đối chiếu CCCD", entry.getValue().metadata().get("note"));
        verify(notifications).publishToPatient(eq(patientId), argThat(message -> "REFUND_PAID_AT_COUNTER".equals(message.type())));
    }

    @Test
    void handingOverNeedsANoteACounterRefundStillOwedAndTheReceptionist() {
        stubOwedItem();
        when(item.getRefundMethod()).thenReturn("COUNTER");
        assertEquals("MSG-39", assertThrows(BillingException.class,
                () -> service.handOverCounterRefund(itemId, "  ", staff(AccountRole.RECEPTIONIST))).code());
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class,
                () -> service.handOverCounterRefund(itemId, "CCCD", staff(AccountRole.ADMIN))).code());
        when(item.getRefundMethod()).thenReturn("BANK_TRANSFER");
        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> service.handOverCounterRefund(itemId, "CCCD", staff(AccountRole.RECEPTIONIST))).code());
        when(item.getRefundMethod()).thenReturn(null);
        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> service.handOverCounterRefund(itemId, "CCCD", staff(AccountRole.RECEPTIONIST))).code());
        verify(item, never()).confirmRefund(any(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test
    void patientConfirmsACounterRefundReachedThemAndTheAuditNamesWhoPaid() {
        UUID appointmentId = UUID.randomUUID();
        UUID patientAccount = UUID.randomUUID();
        UUID receptionist = UUID.randomUUID();
        stubLockedItem(InvoiceItemStatus.REFUNDED);
        when(invoices.findFirstByAppointmentId(appointmentId)).thenReturn(Optional.of(invoice));
        when(invoice.getInvoiceNumber()).thenReturn("INV-1");
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUNDED_VALUE);
        when(item.getRefundMethod()).thenReturn("COUNTER");
        when(item.getRefundedByAccountId()).thenReturn(receptionist);

        service.confirmAppointmentRefundReceipt(appointmentId, true, patientAccount);

        verify(item).recordReceipt(true, NOW);
        verify(audit).record(argThat(entry -> "REFUND_RECEIPT_CONFIRMED".equals(entry.action())
                && "COUNTER".equals(entry.metadata().get("method"))
                && receptionist.toString().equals(entry.metadata().get("refundedByAccountId"))));
        verify(notifications, never()).publishToRoleOnce(any(), any(), any());
    }

    @Test
    void theChosenRefundMethodIsRecordedOnTheAppointmentFee() {
        UUID appointmentId = UUID.randomUUID();
        stubLockedItem(InvoiceItemStatus.PAID);
        when(invoices.findFirstByAppointmentId(appointmentId)).thenReturn(Optional.of(invoice));
        when(items.findAllByInvoiceIdOrderByLineNumber(invoiceId)).thenReturn(List.of(item));
        var bank = new fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService.BankTransferRefund(
                "970436", "0123456789", "NGUYEN VAN AN");

        service.refundAppointmentFee(appointmentId, "Doctor absent", NOW, bank);

        verify(item).requestRefund("Doctor absent");
        verify(item).chooseBankRefund("970436", "0123456789", "NGUYEN VAN AN");
    }

    @Test
    void confirmingABankTransferRefundAsksThePatientToConfirmReceipt() {
        stubOwedItem();
        UUID appointmentId = UUID.randomUUID();
        when(invoice.getAppointmentId()).thenReturn(appointmentId);
        when(item.getRefundMethod()).thenReturn("BANK_TRANSFER");
        when(item.getRefundBankBin()).thenReturn("970436");
        when(item.getRefundBankAccountNumber()).thenReturn("0123456789");
        // After confirmRefund nothing of the invoice is owed any more.
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUND_PENDING_VALUE, InvoiceItemStatus.REFUNDED_VALUE);

        service.confirmRefund(itemId, null, staff(AccountRole.ADMIN));

        verify(notifications).publishToPatient(eq(patientId), argThat(message -> "REFUND_TRANSFERRED".equals(message.type())
                && message.content().contains("****6789") && !message.content().contains("0123456789")));
    }

    @Test
    void patientSaysTheTransferDidNotArriveAndTheAdministratorsAreTold() {
        UUID appointmentId = UUID.randomUUID();
        UUID patientAccount = UUID.randomUUID();
        stubLockedItem(InvoiceItemStatus.REFUNDED);
        when(invoices.findFirstByAppointmentId(appointmentId)).thenReturn(Optional.of(invoice));
        when(invoice.getInvoiceNumber()).thenReturn("INV-1");
        when(invoice.getPatientProfileId()).thenReturn(patientId);
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUNDED_VALUE);
        when(item.getRefundMethod()).thenReturn("BANK_TRANSFER");
        when(item.getRefundBankAccountNumber()).thenReturn("0123456789");

        service.confirmAppointmentRefundReceipt(appointmentId, false, patientAccount);

        verify(item).recordReceipt(false, NOW);
        verify(notifications).publishToRoleOnce(eq(AccountRole.ADMIN), any(), any());
        verify(audit).record(argThat(entry -> "REFUND_RECEIPT_DISPUTED".equals(entry.action())
                && patientAccount.equals(entry.actorAccountId())));
    }

    @Test
    void adminRetransfersAfterANotReceivedReportAndThePatientIsAskedToConfirmAgain() {
        stubDisputedBankRefund();
        var admin = staff(AccountRole.ADMIN);

        service.resolveRefundReceiptDispute(itemId, "RETRANSFERRED", " GD 123 ", admin);

        verify(item).resolveRefundDispute("RETRANSFERRED", NOW, admin.accountId(), "GD 123");
        verify(audit).record(argThat(entry -> "REFUND_DISPUTE_RESOLVED".equals(entry.action())
                && admin.accountId().equals(entry.actorAccountId())));
        verify(notifications).publishToPatient(eq(patientId), argThat(message ->
                "REFUND_RETRANSFERRED".equals(message.type()) && !message.content().contains("0123456789")));
    }

    @Test
    void adminVerifiesTheMoneyWasSentAndThePatientGetsTheResult() {
        stubDisputedBankRefund();

        service.resolveRefundReceiptDispute(itemId, "VERIFIED_SENT", "Sao kê đã ghi có", staff(AccountRole.OWNER));

        verify(item).resolveRefundDispute(eq("VERIFIED_SENT"), eq(NOW), any(), eq("Sao kê đã ghi có"));
        verify(notifications).publishToPatient(eq(patientId), argThat(message ->
                "REFUND_DISPUTE_VERIFIED".equals(message.type()) && message.content().contains("Sao kê đã ghi có")));
    }

    @Test
    void aReportCanOnlyBeAnsweredByAnApproverWithANoteWhileItIsOpen() {
        stubDisputedBankRefund();
        assertEquals("ACCESS_DENIED", assertThrows(BillingException.class, () -> service.resolveRefundReceiptDispute(
                itemId, "VERIFIED_SENT", "ok", staff(AccountRole.RECEPTIONIST))).code());
        assertEquals("MSG-39", assertThrows(BillingException.class, () -> service.resolveRefundReceiptDispute(
                itemId, "VERIFIED_SENT", " ", staff(AccountRole.ADMIN))).code());
        assertEquals("MSG-54", assertThrows(BillingException.class, () -> service.resolveRefundReceiptDispute(
                itemId, "IGNORED", "ok", staff(AccountRole.ADMIN))).code());
        when(item.hasOpenRefundDispute()).thenReturn(false);
        assertEquals("MSG-42", assertThrows(BillingException.class, () -> service.resolveRefundReceiptDispute(
                itemId, "VERIFIED_SENT", "ok", staff(AccountRole.ADMIN))).code());
        verify(item, never()).resolveRefundDispute(any(), any(), any(), any());
        verifyNoInteractions(audit);
    }

    @Test
    void aCounterRefundCannotBeRetransferred() {
        stubDisputedBankRefund();
        when(item.getRefundMethod()).thenReturn("COUNTER");
        assertEquals("MSG-42", assertThrows(BillingException.class, () -> service.resolveRefundReceiptDispute(
                itemId, "RETRANSFERRED", "ok", staff(AccountRole.ADMIN))).code());
        verify(item, never()).resolveRefundDispute(any(), any(), any(), any());
    }

    private void stubDisputedBankRefund() {
        stubLockedItem(InvoiceItemStatus.REFUNDED);
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUNDED_VALUE);
        when(item.getRefundMethod()).thenReturn("BANK_TRANSFER");
        when(item.hasOpenRefundDispute()).thenReturn(true);
        when(item.getRefundBankBin()).thenReturn("970436");
        when(item.getRefundBankAccountNumber()).thenReturn("0123456789");
        when(item.getUnitPriceSnapshot()).thenReturn(BigDecimal.TEN);
        when(item.getQuantity()).thenReturn(1);
        when(invoice.getInvoiceNumber()).thenReturn("INV-1");
        when(invoice.getPatientProfileId()).thenReturn(patientId);
        when(invoice.getAppointmentId()).thenReturn(UUID.randomUUID());
    }

    @Test
    void aReceiptCanOnlyBeGivenOnceTheChosenRefundIsPaid() {
        UUID appointmentId = UUID.randomUUID();
        stubLockedItem(InvoiceItemStatus.REFUND_PENDING);
        when(invoices.findFirstByAppointmentId(appointmentId)).thenReturn(Optional.of(invoice));
        when(item.getRefundStatus()).thenReturn(InvoiceItemStatus.REFUND_PENDING_VALUE);
        when(item.getRefundMethod()).thenReturn("BANK_TRANSFER");

        assertEquals("MSG-42", assertThrows(BillingException.class,
                () -> service.confirmAppointmentRefundReceipt(appointmentId, true, UUID.randomUUID())).code());
        verify(item, never()).recordReceipt(anyBoolean(), any());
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

    @Test
    void listRefundsRejectsOutOfBoundsPaginationWithMsg39() {
        var admin = staff(AccountRole.ADMIN);
        assertEquals("MSG-39", assertThrows(BillingException.class,
                () -> service.listRefunds(admin, "PENDING", -1, 20)).code());
        assertEquals("MSG-39", assertThrows(BillingException.class,
                () -> service.listRefunds(admin, "PENDING", 0, 0)).code());
        assertEquals("MSG-39", assertThrows(BillingException.class,
                () -> service.listRefunds(admin, "PENDING", 0, 101)).code());
        verifyNoInteractions(reads);
    }

    @Test
    void resolveRefundReceiptDisputeRejectsInvalidResolutionWithMsg54() {
        var admin = staff(AccountRole.ADMIN);
        assertEquals("MSG-54", assertThrows(BillingException.class,
                () -> service.resolveRefundReceiptDispute(itemId, "UNKNOWN_RESOLUTION", "note", admin)).code());
        assertEquals("MSG-54", assertThrows(BillingException.class,
                () -> service.resolveRefundReceiptDispute(itemId, null, "note", admin)).code());
        verifyNoInteractions(item, audit);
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
