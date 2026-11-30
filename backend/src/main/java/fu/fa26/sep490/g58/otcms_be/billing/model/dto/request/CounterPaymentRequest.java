package fu.fa26.sep490.g58.otcms_be.billing.model.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;

/** A null element in {@code itemIds} is rejected here: the service sorts the ids and would fail on it. */
public record CounterPaymentRequest(@Size(max = 200) List<@NotNull UUID> itemIds, @NotBlank String method) { }
