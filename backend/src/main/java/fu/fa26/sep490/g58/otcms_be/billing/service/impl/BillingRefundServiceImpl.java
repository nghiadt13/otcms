package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.model.InvoiceItemStatus;
import fu.fa26.sep490.g58.otcms_be.billing.model.PaymentAllocationScope;
import fu.fa26.sep490.g58.otcms_be.billing.model.PaymentAttemptStatus;
import fu.fa26.sep490.g58.otcms_be.billing.model.PaymentChannel;
import fu.fa26.sep490.g58.otcms_be.billing.model.RefundBanks;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceItemJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.model.entity.PaymentAttemptJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.repository.BillingReadRepository;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceItemRepository;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceRepository;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingReadService.ResultPage;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.adminrequest.exception.AdminRequestOperationException;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientClinicalIdentityQueryService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Manual refund workflow on invoice items. Same lock order as payments (invoice, its items, attempts), so a refund
 * request cannot interleave with a payment of the same invoice.
 */
@Service
public class BillingRefundServiceImpl implements BillingRefundService {
    private static final int MAX_TEXT = 500;
    private final InvoiceItemRepository items;
    private final InvoiceRepository invoices;
    private final InvoiceSettlementSupport settlement;
    private final BillingReadRepository reads;
    private final AdminRequestService adminRequests;
    private final PatientClinicalIdentityQueryService identities;
    private final AuditLogWriter audit;
    private final NotificationPublisher notifications;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public BillingRefundServiceImpl(InvoiceItemRepository items, InvoiceRepository invoices, InvoiceSettlementSupport settlement,
            BillingReadRepository reads, AdminRequestService adminRequests, PatientClinicalIdentityQueryService identities, AuditLogWriter audit,
            NotificationPublisher notifications, PlatformTransactionManager transactionManager, Clock clock) {
        this.items = items;
        this.invoices = invoices;
        this.settlement = settlement;
        this.reads = reads;
        this.adminRequests = adminRequests;
        this.identities = identities;
        this.audit = audit;
        this.notifications = notifications;
        this.transactions = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    @Override
    public void requestRefund(UUID itemId, String reason) {
        requestRefund(itemId, reason, null);
    }

    @Override
    public void requestRefund(UUID itemId, String reason, Instant clinicCancelledAppointmentStart) {
        String cleanReason = clean(reason);
        transactions.executeWithoutResult(status -> {
            Locked locked = lockItem(itemId);
            Instant now = Instant.now(clock);
            switch (locked.snapshot().status(locked.item())) {
                case PAID -> {
                    locked.item().requestRefund(cleanReason);
                    locked.item().markRefundRequestedAtIfAbsent(now);
                    if (clinicCancelledAppointmentStart != null) {
                        notifications.publishToPatient(locked.invoice().getPatientProfileId(),
                                NotificationMessages.refundAwaitingClinicCancellation(locked.invoice().getId(),
                                        clinicCancelledAppointmentStart));
                    }
                }
                case PENDING, PAYMENT_PENDING -> {
                    // Never delivered and never paid: void it. The invoice may now be fully paid without it.
                    voidUnpaidClinicalOrder(locked, now);
                    settlement.settleByItems(locked.invoice(), locked.snapshot(), null);
                }
                case VOID, REFUND_PENDING, REFUNDED -> { }
            }
        });
    }

    @Override
    public void requestRefundForServiceOrder(UUID serviceOrderId, String reason) {
        UUID itemId = serviceOrderId == null ? null
                : items.findFirstByServiceOrderId(serviceOrderId).map(InvoiceItemJpaEntity::getId).orElse(null);
        if (itemId != null) requestRefund(itemId, reason);
    }

    @Override
    public void voidUnpaidServiceOrder(UUID serviceOrderId) {
        UUID itemId = serviceOrderId == null ? null
                : items.findFirstByServiceOrderId(serviceOrderId).map(InvoiceItemJpaEntity::getId).orElse(null);
        if (itemId == null) return;
        transactions.executeWithoutResult(status -> {
            Locked locked = lockItem(itemId);
            switch (locked.snapshot().status(locked.item())) {
                case PENDING, PAYMENT_PENDING -> {
                    voidUnpaidClinicalOrder(locked, Instant.now(clock));
                    settlement.settleByItems(locked.invoice(), locked.snapshot(), null);
                }
                // Paid items stay paid (BR-53: no refund when the order is cancelled for an Incomplete visit).
                case PAID, VOID, REFUND_PENDING, REFUNDED -> { }
            }
        });
    }

    @Override
    public void voidUnpaidVisitFee(UUID visitId) {
        // R4-09/R4-10: a walk-in cancelled or closed before payment must not stay collectable (BR-53).
        voidUnpaidItemsOfInvoice(visitId == null ? null
                : invoices.findFirstByVisitId(visitId).map(InvoiceJpaEntity::getId).orElse(null));
    }

    @Override
    public void voidUnpaidAppointmentFee(UUID appointmentId) {
        voidUnpaidItemsOfInvoice(invoiceOfAppointment(appointmentId));
    }

    private void voidUnpaidItemsOfInvoice(UUID invoiceId) {
        if (invoiceId == null) return;
        transactions.executeWithoutResult(status -> {
            InvoiceJpaEntity invoice = settlement.lockInvoiceFresh(invoiceId).orElse(null);
            if (invoice == null) return;
            Instant now = Instant.now(clock);
            InvoiceItemSnapshot snapshot = settlement.lockItems(invoiceId, now);
            boolean voided = false;
            for (InvoiceItemJpaEntity item : snapshot.items()) {
                InvoiceItemStatus itemStatus = snapshot.status(item);
                // Paid (or refund-related) items stay as they are: the clinic never refunds on its own (D7).
                if (itemStatus == InvoiceItemStatus.PENDING || itemStatus == InvoiceItemStatus.PAYMENT_PENDING) {
                    item.markVoided(now);
                    voided = true;
                }
            }
            if (voided) settlement.settleByItems(invoice, snapshot, null);
        });
    }

    @Override
    public void refundAppointmentFee(UUID appointmentId, String reason, Instant appointmentStart) {
        refundAppointmentFee(appointmentId, reason, appointmentStart, null);
    }

    @Override
    public void refundAppointmentFee(UUID appointmentId, String reason, Instant appointmentStart, RefundChoice choice) {
        UUID invoiceId = invoiceOfAppointment(appointmentId);
        if (invoiceId == null) return;
        transactions.executeWithoutResult(status -> {
            for (InvoiceItemJpaEntity item : items.findAllByInvoiceIdOrderByLineNumber(invoiceId)) {
                requestRefund(item.getId(), reason, appointmentStart);
                // Same persistence context: this is the item requestRefund just changed; only owed items take the choice.
                if (choice instanceof CounterRefund counter) {
                    item.chooseCounterRefund(counter.pickupDate());
                } else if (choice instanceof BankTransferRefund bank) {
                    item.chooseBankRefund(bank.bankBin(), bank.accountNumber(), bank.accountName());
                }
            }
        });
    }

    @Override
    public java.util.Optional<AppointmentRefund> findAppointmentRefund(UUID appointmentId) {
        UUID invoiceId = invoiceOfAppointment(appointmentId);
        if (invoiceId == null) return java.util.Optional.empty();
        Instant now = Instant.now(clock);
        return items.findAllByInvoiceIdOrderByLineNumber(invoiceId).stream()
                .filter(item -> item.getRefundStatus() != null)
                .findFirst()
                .map(item -> new AppointmentRefund(methodOf(item.getRefundMethod()), item.getRefundStatus(),
                        item.getRefundPickupDate(), bankShortName(item.getRefundBankBin()),
                        maskAccount(item.getRefundBankAccountNumber()),
                        effectiveReceiptStatus(item.getRefundStatus(), item.getRefundMethod(),
                                item.getRefundReceiptStatus(), item.getRefundedAt(), now)));
    }

    @Override
    public void confirmAppointmentRefundReceipt(UUID appointmentId, boolean received, UUID actorAccountId) {
        UUID invoiceId = invoiceOfAppointment(appointmentId);
        if (invoiceId == null) throw new BillingException("MSG-42");
        transactions.executeWithoutResult(status -> {
            InvoiceJpaEntity invoice = settlement.lockInvoiceFresh(invoiceId).orElseThrow(() -> new BillingException("MSG-41"));
            Instant now = Instant.now(clock);
            List<InvoiceItemJpaEntity> answerable = settlement.lockItems(invoiceId, now).items().stream()
                    // Only refunds whose method the patient chose (counter day or transfer) and still within 72h ask for an answer.
                    .filter(item -> InvoiceItemStatus.REFUNDED_VALUE.equals(item.getRefundStatus())
                            && item.getRefundMethod() != null && item.getRefundReceiptStatus() == null
                            && !isAutoConfirmed(item.getRefundStatus(), item.getRefundMethod(),
                                    item.getRefundReceiptStatus(), item.getRefundedAt(), now))
                    .toList();
            if (answerable.isEmpty()) throw new BillingException("MSG-42");
            answerable.forEach(item -> item.recordReceipt(received, now));
            InvoiceItemJpaEntity first = answerable.get(0);
            Map<String, Object> metadata = new HashMap<>();
            metadata.put("invoiceId", invoiceId.toString());
            metadata.put("appointmentId", appointmentId.toString());
            metadata.put("method", first.getRefundMethod());
            metadata.put("refundedByAccountId", first.getRefundedByAccountId() == null ? null
                    : first.getRefundedByAccountId().toString());
            if ("BANK_TRANSFER".equals(first.getRefundMethod()))
                metadata.put("account", maskAccount(first.getRefundBankAccountNumber()));
            audit.record(AuditEntry.builder("invoice_items", "BILLING",
                            received ? "REFUND_RECEIPT_CONFIRMED" : "REFUND_RECEIPT_DISPUTED", "INVOICE")
                    .entityId(invoiceId).recordLabel(invoice.getInvoiceNumber())
                    .actorAccountId(actorAccountId).actorType("ACCOUNT")
                    .afterState(Map.of("receiptStatus", received ? "RECEIVED" : "NOT_RECEIVED"))
                    .metadata(metadata).build());
            if (!received) {
                var message = NotificationMessages.refundReceiptDisputed(invoiceId, invoice.getInvoiceNumber(),
                        nameOf(invoice.getPatientProfileId()), "BANK_TRANSFER".equals(first.getRefundMethod()));
                // The report time is part of the key: a report made after an administrator answered is a new one.
                String key = "refund-receipt:" + invoiceId + ":NOT_RECEIVED:" + now.toEpochMilli();
                notifications.publishToRoleOnce(AccountRole.ADMIN, message, key);
                notifications.publishToRoleOnce(AccountRole.OWNER, message, key);
            }
        });
    }

    @Override
    public Refund resolveRefundReceiptDispute(UUID itemId, String resolution, String note, AuthenticatedAccount actor) {
        requireApprover(actor);
        if (!"VERIFIED_SENT".equals(resolution) && !"RETRANSFERRED".equals(resolution)) throw new BillingException("MSG-54");
        String cleanNote = clean(note);
        if (cleanNote == null) throw new BillingException("MSG-39");
        return transactions.execute(status -> {
            Locked locked = lockItem(itemId);
            InvoiceItemJpaEntity item = locked.item();
            if (!InvoiceItemStatus.REFUNDED_VALUE.equals(item.getRefundStatus()) || !item.hasOpenRefundDispute()
                    // Only a transfer can be sent again; a counter payout is checked with the staff who paid it.
                    || ("RETRANSFERRED".equals(resolution) && !"BANK_TRANSFER".equals(item.getRefundMethod()))) {
                throw new BillingException("MSG-42");
            }
            Instant now = Instant.now(clock);
            item.resolveRefundDispute(resolution, now, actor.accountId(), cleanNote);
            recordRefundAudit("REFUND_DISPUTE_RESOLVED", locked, actor, Map.of("receiptStatus", "NOT_RECEIVED"),
                    Map.of("resolution", resolution), cleanNote, null);
            UUID appointmentId = locked.invoice().getAppointmentId();
            if (appointmentId != null) {
                notifications.publishToPatient(locked.invoice().getPatientProfileId(),
                        "RETRANSFERRED".equals(resolution)
                                ? NotificationMessages.refundRetransferred(appointmentId,
                                        bankShortName(item.getRefundBankBin()), maskAccount(item.getRefundBankAccountNumber()))
                                : NotificationMessages.refundDisputeVerified(appointmentId, cleanNote));
            }
            return toRefund(item, locked.invoice(), nameOf(locked.invoice().getPatientProfileId()), null);
        });
    }

    private UUID invoiceOfAppointment(UUID appointmentId) {
        return appointmentId == null ? null
                : invoices.findFirstByAppointmentId(appointmentId).map(InvoiceJpaEntity::getId).orElse(null);
    }

    @Override
    public Refund requestRefundApproval(UUID itemId, String note, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        String cleanNote = clean(note);
        return transactions.execute(status -> {
            Locked locked = lockItem(itemId);
            InvoiceItemJpaEntity item = locked.item();
            // Only an owed (REFUND_PENDING) item can be asked for, and only once until the admin answers.
            if (!InvoiceItemStatus.REFUND_PENDING_VALUE.equals(item.getRefundStatus())
                    || adminRequests.pendingRefundApproval(itemId).isPresent()) throw new BillingException("MSG-42");
            Instant now = Instant.now(clock);
            AdminRequestView request = createRefundRequest(item, actor, cleanNote, now);
            recordRefundAudit("REFUND_REQUESTED", locked, actor, Map.of("requested", false), Map.of("requested", true),
                    cleanNote, request);
            publishToApprovers(NotificationMessages.refundApprovalSubmitted(request.id()), request, "SUBMITTED");
            return toRefund(item, locked.invoice(), nameOf(locked.invoice().getPatientProfileId()), request);
        });
    }

    @Override
    public Refund confirmRefund(UUID itemId, String note, AuthenticatedAccount actor) {
        requireApprover(actor);
        String cleanNote = clean(note);
        return transactions.execute(status -> {
            Locked locked = lockItem(itemId);
            InvoiceItemJpaEntity item = locked.item();
            if (!InvoiceItemStatus.REFUND_PENDING_VALUE.equals(item.getRefundStatus())) throw new BillingException("MSG-42");
            Instant now = Instant.now(clock);
            AdminRequestView pendingRequest = adminRequests.pendingRefundApproval(itemId).orElse(null);
            item.confirmRefund(now, actor.accountId(), cleanNote);
            AdminRequestView completedRequest = null;
            if (pendingRequest != null) {
                completedRequest = resolveRefundRequest(pendingRequest, AdminRequestStatus.APPROVED, actor, cleanNote, now);
            }
            recordRefundAudit("REFUND_CONFIRMED", locked, actor,
                    Map.of("refundStatus", InvoiceItemStatus.REFUND_PENDING_VALUE),
                    Map.of("refundStatus", InvoiceItemStatus.REFUNDED_VALUE), cleanNote, pendingRequest);
            if (completedRequest != null) {
                notifications.publishOnce(completedRequest.requestedByAccountId(),
                        NotificationMessages.refundApprovalApproved(completedRequest.id()),
                        refundEventKey(completedRequest, "APPROVED"));
            }
            notifyPatientRefunded(locked);
            return toRefund(item, locked.invoice(), nameOf(locked.invoice().getPatientProfileId()),
                    completedRequest == null ? activeRefundRequest(itemId) : completedRequest);
        });
    }

    @Override
    public Refund handOverCounterRefund(UUID itemId, String note, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        String cleanNote = clean(note);
        if (cleanNote == null) throw new BillingException("MSG-39");
        return transactions.execute(status -> {
            Locked locked = lockItem(itemId);
            InvoiceItemJpaEntity item = locked.item();
            if (!InvoiceItemStatus.REFUND_PENDING_VALUE.equals(item.getRefundStatus())
                    || !"COUNTER".equals(item.getRefundMethod())) throw new BillingException("MSG-42");
            Instant now = Instant.now(clock);
            // The receptionist who hands over the cash is the one recorded as having paid it back.
            AdminRequestView pendingRequest = adminRequests.pendingRefundApproval(itemId).orElse(null);
            item.confirmRefund(now, actor.accountId(), cleanNote);
            if (pendingRequest != null) {
                // Paid at the desk: the approval asked for earlier has nothing left to approve.
                resolveRefundRequest(pendingRequest, AdminRequestStatus.WITHDRAWN, actor, cleanNote, now);
            }
            recordRefundAudit("REFUND_HANDED_OVER", locked, actor,
                    Map.of("refundStatus", InvoiceItemStatus.REFUND_PENDING_VALUE),
                    Map.of("refundStatus", InvoiceItemStatus.REFUNDED_VALUE, "method", "COUNTER"), cleanNote, pendingRequest);
            notifyPatientRefunded(locked);
            return toRefund(item, locked.invoice(), nameOf(locked.invoice().getPatientProfileId()), null);
        });
    }

    /**
     * The patient chose how to be refunded: once nothing of the fee is owed any more, tell them it was paid back
     * and ask them to confirm the money reached them (counter payout or transfer).
     */
    private void notifyPatientRefunded(Locked locked) {
        InvoiceItemJpaEntity item = locked.item();
        UUID appointmentId = locked.invoice().getAppointmentId();
        boolean nothingLeftOwed = locked.snapshot().items().stream()
                .noneMatch(other -> InvoiceItemStatus.REFUND_PENDING_VALUE.equals(other.getRefundStatus()));
        if (appointmentId == null || item.getRefundMethod() == null || !nothingLeftOwed) return;
        notifications.publishToPatient(locked.invoice().getPatientProfileId(),
                "BANK_TRANSFER".equals(item.getRefundMethod())
                        ? NotificationMessages.refundTransferred(appointmentId,
                                bankShortName(item.getRefundBankBin()), maskAccount(item.getRefundBankAccountNumber()))
                        : NotificationMessages.refundPaidAtCounter(appointmentId));
    }

    @Override
    public Refund rejectRefundRequest(UUID itemId, String reason, AuthenticatedAccount actor) {
        requireApprover(actor);
        String cleanReason = clean(reason);
        if (cleanReason == null) throw new BillingException("MSG-39");
        return transactions.execute(status -> {
            Locked locked = lockItem(itemId);
            InvoiceItemJpaEntity item = locked.item();
            AdminRequestView pendingRequest = adminRequests.pendingRefundApproval(itemId).orElse(null);
            if (!InvoiceItemStatus.REFUND_PENDING_VALUE.equals(item.getRefundStatus()) || pendingRequest == null)
                throw new BillingException("MSG-42");
            recordRefundAudit("REFUND_REJECTED", locked, actor, Map.of("requested", true), Map.of("requested", false),
                    cleanReason, pendingRequest);
            AdminRequestView rejected = resolveRefundRequest(pendingRequest, AdminRequestStatus.REJECTED, actor,
                    cleanReason, Instant.now(clock));
            notifications.publishOnce(rejected.requestedByAccountId(),
                    NotificationMessages.refundApprovalRejected(rejected.id()), refundEventKey(rejected, "REJECTED"));
            return toRefund(item, locked.invoice(), nameOf(locked.invoice().getPatientProfileId()), null);
        });
    }

    /** One audit row per step of the refund workflow: who did it, the state change and the note or reason given. */
    private void recordRefundAudit(String action, Locked locked, AuthenticatedAccount actor, Map<String, Object> before,
            Map<String, Object> after, String note, AdminRequestView request) {
        InvoiceItemJpaEntity item = locked.item();
        Map<String, Object> metadata = new HashMap<>();
        metadata.put("invoiceId", locked.invoice().getId().toString());
        metadata.put("amount", amountOf(item.getUnitPriceSnapshot(), item.getQuantity()));
        metadata.put("refundReason", item.getRefundReason());
        metadata.put("note", note);
        if (request != null) {
            metadata.put("requestedByAccountId", request.requestedByAccountId().toString());
            metadata.put("adminRequestId", request.id().toString());
        }
        var entry = AuditEntry.builder("invoice_items", "BILLING", action, "INVOICE_ITEM")
                .entityId(item.getId()).recordLabel(locked.invoice().getInvoiceNumber())
                .actorAccountId(actor.accountId()).actorType("ACCOUNT")
                .beforeState(before).afterState(after).metadata(metadata);
        if (request != null) {
            entry.dedupKey(refundEventKey(request, action));
            audit.recordIfAbsent(entry.build());
        } else {
            audit.record(entry.build());
        }
    }

    private void publishToApprovers(fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessage message,
            AdminRequestView request, String event) {
        String key = refundEventKey(request, event);
        notifications.publishToRoleOnce(AccountRole.ADMIN, message, key);
        notifications.publishToRoleOnce(AccountRole.OWNER, message, key);
    }

    private static String refundEventKey(AdminRequestView request, String event) {
        return "admin-request:" + request.id() + ":" + event;
    }

    @Override
    public ResultPage<Refund> listRefunds(AuthenticatedAccount actor, String status, String method,
            java.time.LocalDate pickupDate, int page, int size) {
        requireRefundStaff(actor);
        String itemStatus = switch (status == null || status.isBlank() ? "PENDING" : status) {
            case "PENDING" -> InvoiceItemStatus.REFUND_PENDING_VALUE;
            case "REFUNDED" -> InvoiceItemStatus.REFUNDED_VALUE;
            default -> throw new BillingException("MSG-54");
        };
        String methodFilter = method == null || method.isBlank() ? null : switch (method) {
            case "COUNTER", "BANK_TRANSFER" -> method;
            default -> throw new BillingException("MSG-54");
        };
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) throw new BillingException("MSG-39");
        List<UUID> requestedItems = itemStatus.equals(InvoiceItemStatus.REFUND_PENDING_VALUE)
                ? adminRequests.refundItemIdsWithPendingRequest()
                : adminRequests.refundItemIdsWithApprovedRequest();
        Collection<UUID> sortIds = requestedItems.isEmpty() ? List.of(new UUID(0L, 0L)) : requestedItems;
        var result = reads.requestedRefunds(itemStatus, methodFilter, pickupDate, sortIds, !requestedItems.isEmpty(),
                PageRequest.of(page, size));
        List<AdminRequestView> requestViews = adminRequests.refundApprovalsForItems(
                result.stream().map(BillingReadRepository.RefundRow::getItemId).toList());
        Map<UUID, AdminRequestView> requestsByItem = new HashMap<>();
        requestViews.forEach(request -> requestsByItem.put(request.invoiceItemId(), request));
        Map<UUID, PatientClinicalIdentityQueryService.ClinicalIdentity> names = identities.findClinicalIdentities(
                new HashSet<>(result.stream().map(BillingReadRepository.RefundRow::getPatientId).toList()));
        Instant now = Instant.now(clock);
        return new ResultPage<>(result.stream().map(row -> new Refund(row.getItemId(), row.getInvoiceId(),
                row.getInvoiceNumber(), row.getPatientId(),
                names.containsKey(row.getPatientId()) ? names.get(row.getPatientId()).fullName() : null,
                row.getDescription(), amountOf(row.getUnitPrice(), row.getQuantity()), row.getRefundStatus(),
                row.getRefundReason(), row.getRefundedAt(), row.getRefundedByAccountId(),
                requestedAt(requestsByItem.get(row.getItemId())), requestedBy(requestsByItem.get(row.getItemId())),
                requestNote(requestsByItem.get(row.getItemId())), row.getRefundNote(),
                methodOf(row.getRefundMethod()), row.getRefundPickupDate(), row.getRefundBankBin(),
                bankShortName(row.getRefundBankBin()), row.getRefundBankAccountNumber(), row.getRefundBankAccountName(),
                effectiveReceiptStatus(row.getRefundStatus(), row.getRefundMethod(),
                        row.getRefundReceiptStatus(), row.getRefundedAt(), now),
                effectiveReceiptAt(row.getRefundStatus(), row.getRefundMethod(),
                        row.getRefundReceiptStatus(), row.getRefundReceiptAt(), row.getRefundedAt(), now),
                row.getRefundDisputeResolution(),
                row.getRefundDisputeResolvedAt(), row.getRefundDisputeNote(),
                row.getRefundRequestedAt() != null ? row.getRefundRequestedAt() : row.getIssuedAt())).toList(),
                page, size, result.getTotalElements(), result.getTotalPages());
    }

    /** Items owed before refund methods existed are paid back at the counter. */
    private static String methodOf(String method) { return method == null ? "COUNTER" : method; }

    private static String bankShortName(String bin) {
        return RefundBanks.byBin(bin).map(RefundBanks.RefundBank::shortName).orElse(null);
    }

    /** Only the last four digits of a bank account leave billing outside the admin refund screen. */
    static String maskAccount(String accountNumber) {
        if (accountNumber == null) return null;
        return accountNumber.length() <= 4 ? "****" : "****" + accountNumber.substring(accountNumber.length() - 4);
    }

    /** Invoice lock first, then every item of it, then the wanted item taken from the locked snapshot. */
    private Locked lockItem(UUID itemId) {
        if (itemId == null) throw new BillingException("MSG-41");
        // Unlocked read only to learn the invoice; the item itself is read again from the locked snapshot.
        UUID invoiceId = items.findFirstById(itemId).orElseThrow(() -> new BillingException("MSG-41")).getInvoiceId();
        InvoiceJpaEntity invoice = settlement.lockInvoiceFresh(invoiceId).orElseThrow(() -> new BillingException("MSG-41"));
        InvoiceItemSnapshot snapshot = settlement.lockItems(invoiceId, Instant.now(clock));
        InvoiceItemJpaEntity item = snapshot.items().stream().filter(candidate -> itemId.equals(candidate.getId()))
                .findFirst().orElseThrow(() -> new BillingException("MSG-41"));
        return new Locked(invoice, snapshot, item);
    }

    private String nameOf(UUID patientId) {
        var identity = identities.findClinicalIdentities(java.util.List.of(patientId)).get(patientId);
        return identity == null ? null : identity.fullName();
    }

    private AdminRequestView createRefundRequest(InvoiceItemJpaEntity item, AuthenticatedAccount actor,
            String note, Instant now) {
        try {
            return adminRequests.create(new AdminRequestDraft(AdminRequestType.REFUND_APPROVAL, actor.accountId(), note,
                    item.getId(), null, null, null, now));
        } catch (AdminRequestOperationException conflict) {
            throw new BillingException("MSG-42", conflict);
        }
    }

    private AdminRequestView resolveRefundRequest(AdminRequestView request, AdminRequestStatus target,
            AuthenticatedAccount actor, String note, Instant now) {
        try {
            return adminRequests.resolve(request.id(), request.version(), target, actor.accountId(), note, now);
        } catch (AdminRequestOperationException conflict) {
            throw new BillingException("MSG-42", conflict);
        }
    }

    private AdminRequestView activeRefundRequest(UUID itemId) {
        return adminRequests.latestRefundApproval(itemId)
                .filter(request -> request.status() == AdminRequestStatus.PENDING
                        || request.status() == AdminRequestStatus.APPROVED)
                .orElse(null);
    }

    private static Refund toRefund(InvoiceItemJpaEntity item, InvoiceJpaEntity invoice, String patientName,
            AdminRequestView request) {
        return new Refund(item.getId(), invoice.getId(), invoice.getInvoiceNumber(), invoice.getPatientProfileId(),
                patientName, item.getDescriptionSnapshot(), amountOf(item.getUnitPriceSnapshot(), item.getQuantity()),
                item.getRefundStatus(), item.getRefundReason(), item.getRefundedAt(), item.getRefundedByAccountId(),
                requestedAt(request), requestedBy(request), requestNote(request), item.getRefundNote(),
                methodOf(item.getRefundMethod()), item.getRefundPickupDate(), item.getRefundBankBin(),
                bankShortName(item.getRefundBankBin()), item.getRefundBankAccountNumber(), item.getRefundBankAccountName(),
                item.getRefundReceiptStatus(), item.getRefundReceiptAt(), item.getRefundDisputeResolution(),
                item.getRefundDisputeResolvedAt(), item.getRefundDisputeNote(),
                item.getRefundRequestedAt() != null ? item.getRefundRequestedAt() : invoice.getIssuedAt());
    }

    private static Instant requestedAt(AdminRequestView request) { return request == null ? null : request.createdAt(); }
    private static UUID requestedBy(AdminRequestView request) { return request == null ? null : request.requestedByAccountId(); }
    private static String requestNote(AdminRequestView request) { return request == null ? null : request.requestNote(); }

    private static boolean isAutoConfirmed(String refundStatus, String refundMethod, String receiptStatus,
            Instant refundedAt, Instant now) {
        return InvoiceItemStatus.REFUNDED_VALUE.equals(refundStatus)
                && refundMethod != null
                && receiptStatus == null
                && refundedAt != null
                && !refundedAt.isAfter(now.minus(AutoConfirmRefundReceiptJob.AUTO_CONFIRM_WINDOW));
    }

    private static String effectiveReceiptStatus(String refundStatus, String refundMethod, String receiptStatus,
            Instant refundedAt, Instant now) {
        return isAutoConfirmed(refundStatus, refundMethod, receiptStatus, refundedAt, now) ? "RECEIVED" : receiptStatus;
    }

    private static Instant effectiveReceiptAt(String refundStatus, String refundMethod, String receiptStatus,
            Instant receiptAt, Instant refundedAt, Instant now) {
        return isAutoConfirmed(refundStatus, refundMethod, receiptStatus, refundedAt, now)
                ? refundedAt.plus(AutoConfirmRefundReceiptJob.AUTO_CONFIRM_WINDOW)
                : receiptAt;
    }

    private static BigDecimal amountOf(BigDecimal unitPrice, int quantity) {
        return unitPrice.multiply(BigDecimal.valueOf(quantity));
    }

    /** The receptionist, the administrator and the owner may list refunds. */
    private static void requireRefundStaff(AuthenticatedAccount actor) {
        if (actor == null || (actor.accountRole() != AccountRole.ADMIN && actor.accountRole() != AccountRole.OWNER
                && actor.accountRole() != AccountRole.RECEPTIONIST)) {
            throw new BillingException("ACCESS_DENIED");
        }
    }

    /** Only the administrator (or the owner) approves or refuses a refund (UC56 AF2). */
    private static void requireApprover(AuthenticatedAccount actor) {
        if (actor == null || (actor.accountRole() != AccountRole.ADMIN && actor.accountRole() != AccountRole.OWNER)) {
            throw new BillingException("ACCESS_DENIED");
        }
    }

    /** Only the receptionist at the counter sends the request to the administrator. */
    private static void requireReceptionist(AuthenticatedAccount actor) {
        if (actor == null || actor.accountRole() != AccountRole.RECEPTIONIST) throw new BillingException("ACCESS_DENIED");
    }

    private static String clean(String text) {
        if (text == null || text.isBlank()) return null;
        String trimmed = text.trim();
        return trimmed.length() <= MAX_TEXT ? trimmed : trimmed.substring(0, MAX_TEXT);
    }

    private static void voidUnpaidClinicalOrder(Locked locked, Instant now) {
        InvoiceItemJpaEntity item = locked.item();
        PaymentAttemptJpaEntity attempt = locked.snapshot().attemptOf(item);
        if (attempt != null && attempt.getAllocationScope() == PaymentAllocationScope.CLINICAL_VISIT
                && attempt.getChannel() == PaymentChannel.COUNTER_QR
                && attempt.getStatus() == PaymentAttemptStatus.PENDING) {
            // The PayOS link cannot be trusted for a changed order set. Hide it at reception and require a provider
            // status check; if money still arrives for the voided line, settlement flags it for a manual refund.
            attempt.requireReconciliation("A clinical order in the visit QR was cancelled", null);
        }
        item.markVoided(now);
    }

    private record Locked(InvoiceJpaEntity invoice, InvoiceItemSnapshot snapshot, InvoiceItemJpaEntity item) { }
}
