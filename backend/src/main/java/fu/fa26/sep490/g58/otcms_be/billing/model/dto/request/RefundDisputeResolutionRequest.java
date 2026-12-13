package fu.fa26.sep490.g58.otcms_be.billing.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code POST /invoice-items/{id}/refund-dispute-resolution}: how the admin answered a "not received" report
 * ({@code VERIFIED_SENT} or {@code RETRANSFERRED}) and the check behind it (bank statement, transaction code...).
 */
public record RefundDisputeResolutionRequest(@NotBlank @Size(max = 32) String resolution,
        @NotBlank @Size(max = 500) String note) { }
