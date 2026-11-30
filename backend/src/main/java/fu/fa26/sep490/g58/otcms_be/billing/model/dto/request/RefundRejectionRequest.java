package fu.fa26.sep490.g58.otcms_be.billing.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Body of {@code POST /invoice-items/{id}/refund-rejection}: the admin must say why the request is refused. */
public record RefundRejectionRequest(@NotBlank @Size(max = 500) String reason) { }
