package fu.fa26.sep490.g58.otcms_be.staff.model.dto.request;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;

public record ShiftSlotMutationRequest(@NotNull Instant startTime) { }
