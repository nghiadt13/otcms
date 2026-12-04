package fu.fa26.sep490.g58.otcms_be.staff.model.dto.request;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public record ShiftDutySlotRequest(@NotNull Instant startsAt, @NotNull Instant endsAt,
        UUID targetStaffId) { }
