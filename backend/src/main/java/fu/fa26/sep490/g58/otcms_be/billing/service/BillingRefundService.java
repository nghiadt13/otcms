package fu.fa26.sep490.g58.otcms_be.billing.service;

import fu.fa26.sep490.g58.otcms_be.billing.service.BillingReadService.ResultPage;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Manual refunds (D7: the clinic never refunds automatically and never calls a refund API of PayOS). An item that
 * cannot be delivered after it was paid becomes REFUND_PENDING; an admin pays the patient back by hand and confirms.
 */
public interface BillingRefundService {
    /**
     * The item will not be delivered (clinic cancelled the appointment, order cancelled or changed). A PAID item
     * becomes REFUND_PENDING; an unpaid item is voided (a PayOS payment that still arrives for it later lands as
     * REFUND_PENDING). Idempotent; unknown item is MSG-41. Joins the caller's transaction when there is one.
     */
    void requestRefund(UUID itemId, String reason);

    /**
     * As {@link #requestRefund(UUID, String)}; when the item was paid, also tells the patient with MSG-97 that the
     * clinic cancelled the appointment that started at {@code clinicCancelledAppointmentStart}.
     */
    void requestRefund(UUID itemId, String reason, Instant clinicCancelledAppointmentStart);

    /**
     * The service order was cancelled without being performed and its visit is Incomplete: an unpaid item of the order
     * is voided; a paid item stays paid (BR-53, no refund). Idempotent; an order without an item is nothing to do.
     */
    void voidUnpaidServiceOrder(UUID serviceOrderId);

    /**
     * The clinic could not perform a service order (D7): a PAID item becomes REFUND_PENDING, an unpaid one is voided.
     * Idempotent; an order without a fee item is nothing to do. Joins the caller's transaction when there is one.
     */
    void requestRefundForServiceOrder(UUID serviceOrderId, String reason);

    /**
     * The appointment will not take place and the clinic is not at fault (patient cancelled, no-show): its unpaid fee
     * item is voided; a paid fee stays paid (no refund, D7). Idempotent; no invoice is nothing to do.
     */
    void voidUnpaidAppointmentFee(UUID appointmentId);

    /** The walk-in visit was cancelled or closed unpaid: its PENDING visit fee is voided; a paid fee stays paid. Idempotent. */
    void voidUnpaidVisitFee(UUID visitId);

    /**
     * The clinic cancelled the appointment (doctor absent, nobody to replace): an unpaid fee item is voided, a paid
     * one becomes REFUND_PENDING and the patient gets MSG-97 for the appointment that started at {@code appointmentStart}.
     */
    void refundAppointmentFee(UUID appointmentId, String reason, Instant appointmentStart);

    /**
     * As {@link #refundAppointmentFee(UUID, String, Instant)}, and records how the patient will receive the money on
     * every item that became owed. The caller has validated the choice (bank, OTP, pickup day).
     */
    void refundAppointmentFee(UUID appointmentId, String reason, Instant appointmentStart, RefundChoice choice);

    /** How the patient of an appointment is being refunded, or empty when nothing of it is owed or refunded. */
    java.util.Optional<AppointmentRefund> findAppointmentRefund(UUID appointmentId);

    /**
     * The patient says whether a bank-transfer refund of the appointment arrived. The caller has checked the patient
     * may act for the appointment. Only a REFUNDED bank-transfer refund without an answer yet can be answered
     * (MSG-42 otherwise); NOT_RECEIVED tells the administrators so they can check the transfer.
     */
    void confirmAppointmentRefundReceipt(UUID appointmentId, boolean received, UUID actorAccountId);
    /**
     * ADMIN or OWNER answer a patient's NOT_RECEIVED report after checking it. {@code resolution} is VERIFIED_SENT
     * (the money was checked as sent; the receipt stays NOT_RECEIVED) or RETRANSFERRED (bank transfer only: the money
     * was sent again to the same account and the patient is asked to confirm anew). The note is required (MSG-39), an
     * item without an open report is MSG-42 and any other resolution is MSG-54. An audit row is written and the
     * patient is told.
     */
    Refund resolveRefundReceiptDispute(UUID itemId, String resolution, String note, AuthenticatedAccount actor);

    /**
     * RECEPTIONIST only. Asks the admin to approve the refund of a REFUND_PENDING item (the item stays REFUND_PENDING,
     * the request is recorded on it) and writes an audit row. Any other state, or a request already waiting, is MSG-42.
     */
    Refund requestRefundApproval(UUID itemId, String note, AuthenticatedAccount actor);

    /**
     * ADMIN or OWNER approve the refund (UC56 AF2) after the money was paid back. REFUND_PENDING becomes REFUNDED and an
     * audit row is written; any other state is MSG-42. The receptionist cannot confirm: she can only request.
     */
    Refund confirmRefund(UUID itemId, String note, AuthenticatedAccount actor);

    /**
     * RECEPTIONIST hands the money of a counter refund (method COUNTER) to the patient at the desk and records it:
     * REFUND_PENDING becomes REFUNDED with the receptionist as the one who paid, the note (required, MSG-39) says how
     * the patient was identified, and an audit row is written. A waiting approval request for it is withdrawn. The
     * patient is then asked to confirm the money reached them. Any other item or state is MSG-42.
     */
    Refund handOverCounterRefund(UUID itemId, String note, AuthenticatedAccount actor);

    /**
     * ADMIN or OWNER refuse a waiting request: the item is owed again (request cleared) and an audit row keeps the
     * reason. An item without a waiting request is MSG-42.
     */
    Refund rejectRefundRequest(UUID itemId, String reason, AuthenticatedAccount actor);

    /** RECEPTIONIST, ADMIN or OWNER. {@code status}: PENDING (default, REFUND_PENDING items, requested ones first) or REFUNDED; anything else is MSG-54. */
    default ResultPage<Refund> listRefunds(AuthenticatedAccount actor, String status, int page, int size) {
        return listRefunds(actor, status, null, page, size);
    }

    /**
     * As {@link #listRefunds(AuthenticatedAccount, String, int, int)}, limited to one refund method when
     * {@code method} is COUNTER or BANK_TRANSFER (an item without a method counts as COUNTER); any other value is MSG-54.
     */
    default ResultPage<Refund> listRefunds(AuthenticatedAccount actor, String status, String method, int page, int size) {
        return listRefunds(actor, status, method, null, page, size);
    }

    /** As above, limited to counter refunds the patient collects on {@code pickupDate} when it is given. */
    ResultPage<Refund> listRefunds(AuthenticatedAccount actor, String status, String method, java.time.LocalDate pickupDate,
            int page, int size);

    /** How the patient chose to receive an owed refund. */
    sealed interface RefundChoice permits CounterRefund, BankTransferRefund { }
    /** At the clinic counter on {@code pickupDate}. */
    record CounterRefund(java.time.LocalDate pickupDate) implements RefundChoice { }
    /** By bank transfer to an account the patient verified with an email code. */
    record BankTransferRefund(String bankBin, String accountNumber, String accountName) implements RefundChoice { }

    /**
     * {@code method} is COUNTER or BANK_TRANSFER, {@code status} REFUND_PENDING or REFUNDED. The account number is
     * masked; {@code receiptStatus} (RECEIVED / NOT_RECEIVED) is the patient's answer for a bank transfer.
     */
    record AppointmentRefund(String method, String status, java.time.LocalDate pickupDate, String bankShortName,
            String maskedAccountNumber, String receiptStatus) { }

    /**
     * {@code status} is REFUND_PENDING or REFUNDED; {@code amount} is the item's line total. {@code requestedAt} is set
     * while (or after) the admin's approval was asked for; {@code requestedByAccountId} and {@code requestNote} say by
     * whom and why. {@code refundNote} is the admin's note given when confirming (null until then or when left blank).
     * {@code method} is COUNTER (also for items recorded before methods existed) or BANK_TRANSFER, with the pickup day
     * or the bank account the money goes to; {@code receiptStatus} is the patient's answer after a bank transfer.
     * {@code disputeResolution} (VERIFIED_SENT / RETRANSFERRED), {@code disputeResolvedAt} and {@code disputeNote} are
     * the administrator's answer to a NOT_RECEIVED report; all null while it is unanswered.
     */
    record Refund(UUID itemId, UUID invoiceId, String invoiceNumber, UUID patientId, String patientName,
            String description, BigDecimal amount, String status, String reason, Instant refundedAt,
            UUID refundedByAccountId, Instant requestedAt, UUID requestedByAccountId, String requestNote,
            String refundNote, String method, java.time.LocalDate pickupDate, String bankBin, String bankShortName,
            String bankAccountNumber, String bankAccountName, String receiptStatus, Instant receiptAt,
            String disputeResolution, Instant disputeResolvedAt, String disputeNote, Instant refundRequestedAt) {
        public Refund(UUID itemId, UUID invoiceId, String invoiceNumber, UUID patientId, String patientName,
                String description, BigDecimal amount, String status, String reason, Instant refundedAt,
                UUID refundedByAccountId, Instant requestedAt, UUID requestedByAccountId, String requestNote,
                String refundNote, String method, java.time.LocalDate pickupDate, String bankBin, String bankShortName,
                String bankAccountNumber, String bankAccountName, String receiptStatus, Instant receiptAt,
                String disputeResolution, Instant disputeResolvedAt, String disputeNote) {
            this(itemId, invoiceId, invoiceNumber, patientId, patientName, description, amount, status, reason,
                    refundedAt, refundedByAccountId, requestedAt, requestedByAccountId, requestNote, refundNote,
                    method, pickupDate, bankBin, bankShortName, bankAccountNumber, bankAccountName, receiptStatus,
                    receiptAt, disputeResolution, disputeResolvedAt, disputeNote, requestedAt);
        }
    }
}
