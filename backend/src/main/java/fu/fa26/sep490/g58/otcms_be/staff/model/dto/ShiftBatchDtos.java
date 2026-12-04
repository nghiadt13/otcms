package fu.fa26.sep490.g58.otcms_be.staff.model.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/** Request/response DTOs for atomic multi-day shift scheduling. */
public final class ShiftBatchDtos {
    private ShiftBatchDtos() { }

    public record AssignmentRequest(
            @NotNull UUID staffId,
            UUID roomId,
            @NotNull LocalDate date,
            LocalTime startTime,
            LocalTime endTime,
            UUID shiftTemplateId,
            @Min(0) @Max(1) Integer endDayOffset) { }

    public record CreateRequest(@NotEmpty @Size(max = 200) List<@NotNull @Valid AssignmentRequest> items) { }

    public record CopyWeekRequest(@NotNull LocalDate sourceWeekStart, @NotNull LocalDate targetWeekStart) { }

    public enum Outcome { CREATED, DUPLICATE }

    public record ItemResult(int index, UUID staffId, LocalDate date, UUID shiftId, Outcome outcome) { }

    public record Response(List<ItemResult> items, int createdCount, int duplicateCount) {
        public Response { items = List.copyOf(items); }
    }
}
