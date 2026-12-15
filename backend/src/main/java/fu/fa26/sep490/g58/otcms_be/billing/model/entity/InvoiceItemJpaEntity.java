package fu.fa26.sep490.g58.otcms_be.billing.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "invoice_items")
@IdClass(InvoiceItemJpaEntity.Key.class)
public class InvoiceItemJpaEntity {
    @Column(name = "id", nullable = false, unique = true)
    private UUID id = UUID.randomUUID();
    @Id
    @Column(name = "invoice_id", nullable = false)
    private UUID invoiceId;
    @Id
    @Column(name = "line_number", nullable = false)
    private int lineNumber;
    @Column(name = "service_id")
    private UUID serviceId;
    @Column(name = "service_order_id")
    private UUID serviceOrderId;
    @Column(name = "payment_attempt_id")
    private UUID paymentAttemptId;
    @Column(name = "voided_at")
    private Instant voidedAt;
    @Column(name = "refund_status", length = 16)
    private String refundStatus;
    @Column(name = "refund_reason", columnDefinition = "text")
    private String refundReason;
    @Column(name = "refunded_at")
    private Instant refundedAt;
    @Column(name = "refunded_by_account_id")
    private UUID refundedByAccountId;
    @Column(name = "refund_note", columnDefinition = "text")
    private String refundNote;
    @Column(name = "refund_requested_at")
    private Instant refundRequestedAt;
    @Column(name = "refund_requested_by_account_id")
    private UUID refundRequestedByAccountId;
    @Column(name = "refund_request_note", columnDefinition = "text")
    private String refundRequestNote;
    @Column(name = "refund_method", length = 16)
    private String refundMethod;
    @Column(name = "refund_pickup_date")
    private LocalDate refundPickupDate;
    @Column(name = "refund_bank_bin", length = 8)
    private String refundBankBin;
    @Column(name = "refund_bank_account_number", length = 32)
    private String refundBankAccountNumber;
    @Column(name = "refund_bank_account_name", length = 100)
    private String refundBankAccountName;
    @Column(name = "refund_receipt_status", length = 16)
    private String refundReceiptStatus;
    @Column(name = "refund_receipt_at")
    private Instant refundReceiptAt;
    @Column(name = "refund_dispute_resolution", length = 16)
    private String refundDisputeResolution;
    @Column(name = "refund_dispute_resolved_at")
    private Instant refundDisputeResolvedAt;
    @Column(name = "refund_dispute_resolved_by_account_id")
    private UUID refundDisputeResolvedByAccountId;
    @Column(name = "refund_dispute_note", columnDefinition = "text")
    private String refundDisputeNote;
    @Column(name = "description_snapshot", nullable = false, length = 255)
    private String descriptionSnapshot;
    @Column(nullable = false)
    private int quantity;
    @Column(name = "unit_price_snapshot", nullable = false, precision = 14, scale = 2)
    private BigDecimal unitPriceSnapshot;

    protected InvoiceItemJpaEntity() { }

    public InvoiceItemJpaEntity(UUID invoiceId, int lineNumber, UUID serviceId, String description,
            int quantity, BigDecimal unitPrice) {
        this.invoiceId = invoiceId;
        this.lineNumber = lineNumber;
        this.serviceId = serviceId;
        this.descriptionSnapshot = description;
        this.quantity = quantity;
        this.unitPriceSnapshot = unitPrice;
    }

    public UUID getInvoiceId() { return invoiceId; }
    public UUID getId() { return id; }
    public UUID getServiceOrderId() { return serviceOrderId; }
    public void setServiceOrderId(UUID serviceOrderId) { this.serviceOrderId = serviceOrderId; }
    public UUID getPaymentAttemptId() { return paymentAttemptId; }
    public void setPaymentAttemptId(UUID paymentAttemptId) { this.paymentAttemptId = paymentAttemptId; }
    public Instant getVoidedAt() { return voidedAt; }
    public String getRefundStatus() { return refundStatus; }
    public String getRefundReason() { return refundReason; }
    public Instant getRefundedAt() { return refundedAt; }
    public UUID getRefundedByAccountId() { return refundedByAccountId; }
    /** Cancels an unpaid item. Idempotent; never touches payment or refund fields. */
    public void markVoided(Instant now) { if (voidedAt == null) voidedAt = now; }
    /** Flags a paid item as owed back to the patient. Idempotent: the first reason is kept. */
    public void requestRefund(String reason) {
        if (refundStatus == null) { refundStatus = "REFUND_PENDING"; refundReason = reason; }
    }
    /** Sets the initial refund request timestamp when the patient or clinic opens a refund. */
    public void markRefundRequestedAtIfAbsent(Instant now) {
        if (refundRequestedAt == null) refundRequestedAt = now;
    }
    /** The admin confirms the money was paid back; {@code note} (nullable) says how. */
    public void confirmRefund(Instant now, UUID accountId, String note) {
        refundStatus = "REFUNDED"; refundedAt = now; refundedByAccountId = accountId; refundNote = note;
    }
    public String getRefundNote() { return refundNote; }
    public Instant getRefundRequestedAt() { return refundRequestedAt; }
    public UUID getRefundRequestedByAccountId() { return refundRequestedByAccountId; }
    public String getRefundRequestNote() { return refundRequestNote; }
    /** A receptionist asks the admin to approve the refund of this REFUND_PENDING item. */
    public void markRefundRequested(Instant now, UUID accountId, String note) {
        refundRequestedAt = now; refundRequestedByAccountId = accountId; refundRequestNote = note;
    }
    /** The admin refused the request: the item is owed again and may be requested anew. */
    public void clearRefundRequest() {
        refundRequestedAt = null; refundRequestedByAccountId = null; refundRequestNote = null;
    }
    public String getRefundMethod() { return refundMethod; }
    public LocalDate getRefundPickupDate() { return refundPickupDate; }
    public String getRefundBankBin() { return refundBankBin; }
    public String getRefundBankAccountNumber() { return refundBankAccountNumber; }
    public String getRefundBankAccountName() { return refundBankAccountName; }
    public String getRefundReceiptStatus() { return refundReceiptStatus; }
    public Instant getRefundReceiptAt() { return refundReceiptAt; }
    /** The patient will collect this owed refund at the counter on {@code pickupDate}. First choice wins. */
    public void chooseCounterRefund(LocalDate pickupDate) {
        if (refundMethod != null || !"REFUND_PENDING".equals(refundStatus)) return;
        refundMethod = "COUNTER"; refundPickupDate = pickupDate;
    }
    /** The patient will receive this owed refund by bank transfer to a verified account. First choice wins. */
    public void chooseBankRefund(String bankBin, String accountNumber, String accountName) {
        if (refundMethod != null || !"REFUND_PENDING".equals(refundStatus)) return;
        refundMethod = "BANK_TRANSFER"; refundBankBin = bankBin;
        refundBankAccountNumber = accountNumber; refundBankAccountName = accountName;
    }
    /** The patient says whether the refund (counter payout or transfer) reached them; a new answer reopens any dispute. */
    public void recordReceipt(boolean received, Instant now) {
        refundReceiptStatus = received ? "RECEIVED" : "NOT_RECEIVED"; refundReceiptAt = now;
        refundDisputeResolution = null; refundDisputeResolvedAt = null;
        refundDisputeResolvedByAccountId = null; refundDisputeNote = null;
    }
    public String getRefundDisputeResolution() { return refundDisputeResolution; }
    public Instant getRefundDisputeResolvedAt() { return refundDisputeResolvedAt; }
    public UUID getRefundDisputeResolvedByAccountId() { return refundDisputeResolvedByAccountId; }
    public String getRefundDisputeNote() { return refundDisputeNote; }
    /** The patient reported NOT_RECEIVED and no administrator has answered yet. */
    public boolean hasOpenRefundDispute() {
        return "NOT_RECEIVED".equals(refundReceiptStatus) && refundDisputeResolution == null;
    }
    /**
     * The administrator checked the report: the money was sent (VERIFIED_SENT, the receipt stays NOT_RECEIVED) or was
     * transferred again (RETRANSFERRED, the receipt is cleared so the patient confirms it anew).
     */
    public void resolveRefundDispute(String resolution, Instant now, UUID accountId, String note) {
        refundDisputeResolution = resolution; refundDisputeResolvedAt = now;
        refundDisputeResolvedByAccountId = accountId; refundDisputeNote = note;
        if ("RETRANSFERRED".equals(resolution)) { refundReceiptStatus = null; refundReceiptAt = null; }
    }
    public int getLineNumber() { return lineNumber; }
    public UUID getServiceId() { return serviceId; }
    public String getDescriptionSnapshot() { return descriptionSnapshot; }
    public int getQuantity() { return quantity; }
    public BigDecimal getUnitPriceSnapshot() { return unitPriceSnapshot; }

    public static class Key implements Serializable {
        private UUID invoiceId;
        private int lineNumber;
        public Key() { }
        @Override public boolean equals(Object other) {
            return other instanceof Key key && lineNumber == key.lineNumber && Objects.equals(invoiceId, key.invoiceId);
        }
        @Override public int hashCode() { return Objects.hash(invoiceId, lineNumber); }
    }
}
