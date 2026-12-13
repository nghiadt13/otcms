package fu.fa26.sep490.g58.otcms_be.staff.model.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class ShiftUnavailabilityDtos {
    private ShiftUnavailabilityDtos() { }

    public record CreateRequest(@NotNull Instant startsAt, @NotNull Instant endsAt,
            @NotBlank @Size(max = 1000) String reason) { }

    public record DecisionRequest(@PositiveOrZero long version, @Size(max = 1000) String note) { }

    public record RequestItem(String id, String status, String reason, String staffProfileId, String staffName,
            String staffRole, Instant startsAt, Instant endsAt, Instant createdAt, Instant resolvedAt,
            String resolutionNote, long version) { }

    public record PageResponse(List<RequestItem> items, int page, int size, long totalItems, int totalPages) { }

    public record MinePageResponse(List<RequestItem> items, int page, int size, long totalItems, int totalPages,
            StatusCounts counts) { }

    public record StatusCounts(long pending, long approved, long rejected, long withdrawn) { }

    public record ShiftImpact(String id, Instant startsAt, Instant endsAt, String roomName) { }

    public record AppointmentImpact(String appointmentId, String status, Instant startsAt, Instant occupiedUntil,
            String patientName, String serviceName) { }

    public record ImpactResponse(RequestItem request, List<ShiftImpact> shifts,
            List<AppointmentImpact> appointments, long activeCareCount, boolean canApprove) { }
}
