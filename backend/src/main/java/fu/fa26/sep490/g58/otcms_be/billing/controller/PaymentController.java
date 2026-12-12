package fu.fa26.sep490.g58.otcms_be.billing.controller;

import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.CounterPaymentRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.PaymentAttemptRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.response.PaymentAttemptResponse;
import fu.fa26.sep490.g58.otcms_be.billing.service.PaymentService;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Validated
public class PaymentController {
    /** Same bound as the stored idempotency_key column (VARCHAR(128)): a longer key would fail in the database. */
    private static final String IDEMPOTENCY_KEY_PATTERN = "[\\x21-\\x7E]{1,128}";
    private final PaymentService payments;
    public PaymentController(PaymentService payments) { this.payments = payments; }

    @PostMapping("/invoices/{invoiceId}/counter-payments")
    public PaymentAttemptResponse counterPayment(@PathVariable UUID invoiceId,
            @Valid @RequestBody CounterPaymentRequest request,
            @RequestHeader("Idempotency-Key") @Pattern(regexp = IDEMPOTENCY_KEY_PATTERN) String key,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.recordCounterPayment(invoiceId, request, actor, key);
    }

    @PostMapping("/visits/{visitId}/clinical-order-counter-payments")
    @org.springframework.security.access.prepost.PreAuthorize("hasAuthority('ROLE_RECEPTIONIST')")
    public PaymentAttemptResponse clinicalVisitCounterPayment(@PathVariable UUID visitId,
            @Valid @RequestBody CounterPaymentRequest request,
            @RequestHeader("Idempotency-Key") String key,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        if (request == null || !"CASH".equals(request.method())) {
            throw new fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException("PAYMENT_METHOD_INVALID");
        }
        return payments.recordClinicalVisitCounterPayment(visitId, request.itemIds(), actor, key);
    }

    @PostMapping("/visits/{visitId}/clinical-order-payment-attempts")
    @org.springframework.security.access.prepost.PreAuthorize("hasAnyAuthority('ROLE_RECEPTIONIST', 'ROLE_DOCTOR')")
    public PaymentAttemptResponse clinicalVisitCounterQr(@PathVariable UUID visitId,
            @RequestBody(required = false) PaymentAttemptRequest request,
            @RequestHeader("Idempotency-Key") String key,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        if (request == null || request.channel() != fu.fa26.sep490.g58.otcms_be.billing.model.PaymentChannel.COUNTER_QR) {
            throw new fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException("PAYMENT_CHANNEL_INVALID");
        }
        return payments.createClinicalVisitCounterQrAttempt(visitId, request.itemIds(), actor, key);
    }

    @PostMapping("/invoices/{invoiceId}/payment-attempts")
    public PaymentAttemptResponse onlineAttempt(@PathVariable UUID invoiceId,
            @Valid @RequestBody(required = false) PaymentAttemptRequest request,
            @RequestHeader("Idempotency-Key") @Pattern(regexp = IDEMPOTENCY_KEY_PATTERN) String key,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.createOnlineAttempt(invoiceId, request, actor, key);
    }

    @GetMapping("/payment-attempts/{attemptId}")
    public PaymentAttemptResponse getAttempt(@PathVariable UUID attemptId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.getAttempt(attemptId, actor);
    }

    @GetMapping("/invoices/{invoiceId}/active-payment-attempt")
    public org.springframework.http.ResponseEntity<PaymentAttemptResponse> activePendingAttempt(
            @PathVariable UUID invoiceId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.findActivePendingAttempt(invoiceId, actor)
                .map(org.springframework.http.ResponseEntity::ok)
                .orElseGet(() -> org.springframework.http.ResponseEntity.noContent().build());
    }

    @PostMapping("/payment-attempts/{attemptId}/counter-qr-cancellation")
    public PaymentAttemptResponse cancelCounterQr(@PathVariable UUID attemptId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.cancelCounterQr(attemptId, actor);
    }

    @PostMapping("/payment-attempts/{attemptId}/online-cancellation")
    public PaymentAttemptResponse cancelOnlineForCounter(@PathVariable UUID attemptId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.cancelOnlineAttemptForCounter(attemptId, actor);
    }

    @PostMapping("/payment-attempts/{attemptId}/reconciliation")
    public PaymentAttemptResponse reconcile(@PathVariable UUID attemptId,
            @AuthenticationPrincipal AuthenticatedAccount actor) {
        return payments.reconcile(attemptId, actor);
    }
}
