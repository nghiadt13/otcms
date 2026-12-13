package fu.fa26.sep490.g58.otcms_be.billing.controller;

import fu.fa26.sep490.g58.otcms_be.billing.model.RefundBanks;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.RefundConfirmationRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.RefundDisputeResolutionRequest;
import fu.fa26.sep490.g58.otcms_be.billing.model.dto.request.RefundRejectionRequest;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingReadService.ResultPage;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService.Refund;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
// UC56 AF2, BR-53: the receptionist asks the administrator to approve a refund; only the administrator (or owner)
// approves it after the money is paid back, or refuses the request. Every step is audited.
@PreAuthorize("hasAnyAuthority('ROLE_ADMIN','ROLE_OWNER','ROLE_RECEPTIONIST')")
public class BillingRefundController {
    private final BillingRefundService refunds;
    public BillingRefundController(BillingRefundService refunds) { this.refunds = refunds; }

    @GetMapping("/admin/refunds")
    public ResponseEntity<ResultPage<Refund>> list(@AuthenticationPrincipal AuthenticatedAccount actor,
            @RequestParam(defaultValue = "PENDING") String status, @RequestParam(required = false) String method,
            @RequestParam(required = false) java.time.LocalDate pickupDate,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(refunds.listRefunds(actor, status, method, pickupDate, page, size));
    }

    /** Banks a refund can be transferred to; the patient picks one when choosing a bank-transfer refund. */
    @GetMapping("/refund-banks")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<java.util.List<RefundBanks.RefundBank>> banks() {
        return ResponseEntity.ok(RefundBanks.all());
    }

    /** The receptionist asks the admin to approve the refund of an Awaiting Refund item. */
    @PostMapping("/invoice-items/{itemId}/refund-request")
    @PreAuthorize("hasAuthority('ROLE_RECEPTIONIST')")
    public ResponseEntity<Refund> request(@AuthenticationPrincipal AuthenticatedAccount actor, @PathVariable UUID itemId,
            @Valid @RequestBody(required = false) RefundConfirmationRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(refunds.requestRefundApproval(itemId, request == null ? null : request.note(), actor));
    }

    /** The admin refuses a waiting request; the reason is required. */
    @PostMapping("/invoice-items/{itemId}/refund-rejection")
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN','ROLE_OWNER')")
    public ResponseEntity<Refund> reject(@AuthenticationPrincipal AuthenticatedAccount actor, @PathVariable UUID itemId,
            @Valid @RequestBody RefundRejectionRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(refunds.rejectRefundRequest(itemId, request.reason(), actor));
    }

    /**
     * The receptionist hands a counter refund to the patient at the desk; the note (how the patient was identified)
     * is required.
     */
    @PostMapping("/invoice-items/{itemId}/counter-refund-handover")
    @PreAuthorize("hasAuthority('ROLE_RECEPTIONIST')")
    public ResponseEntity<Refund> handOver(@AuthenticationPrincipal AuthenticatedAccount actor, @PathVariable UUID itemId,
            @Valid @RequestBody(required = false) RefundConfirmationRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(refunds.handOverCounterRefund(itemId, request == null ? null : request.note(), actor));
    }

    /** The admin answers a patient's "refund not received" report: money checked as sent, or sent again. */
    @PostMapping("/invoice-items/{itemId}/refund-dispute-resolution")
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN','ROLE_OWNER')")
    public ResponseEntity<Refund> resolveDispute(@AuthenticationPrincipal AuthenticatedAccount actor,
            @PathVariable UUID itemId, @Valid @RequestBody RefundDisputeResolutionRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(refunds.resolveRefundReceiptDispute(itemId, request.resolution(), request.note(), actor));
    }

    @PostMapping("/invoice-items/{itemId}/refund-confirmation")
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN','ROLE_OWNER')")
    public ResponseEntity<Refund> confirm(@AuthenticationPrincipal AuthenticatedAccount actor, @PathVariable UUID itemId,
            @Valid @RequestBody(required = false) RefundConfirmationRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(refunds.confirmRefund(itemId, request == null ? null : request.note(), actor));
    }
}
