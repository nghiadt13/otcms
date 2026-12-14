package fu.fa26.sep490.g58.otcms_be.visit.model.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * DTOs for the unified reception counter queue (plain daily numbers: 1, 2, 3...).
 */
public final class ReceptionCounterQueueDtos {
    private ReceptionCounterQueueDtos() { }

    public enum TicketKind {
        WALK_IN,
        UNPAID_APPOINTMENT,
        CASH_CLINICAL_ORDER
    }

    public enum CounterServiceType {
        BOOKING,
        APPOINTMENT_PAYMENT,
        CLINICAL_ORDER_PAYMENT
    }

    public enum DispatchAction {
        OPEN_APPOINTMENT,
        OPEN_CASH_PAYMENT,
        OPEN_PATIENT_SEARCH
    }

    public record DispatchTargetResponse(
            UUID entryId,
            DispatchAction action,
            UUID patientProfileId,
            String patientCode,
            String patientName,
            UUID appointmentId,
            UUID visitId,
            String searchHint,
            String notice) { }

    public record PublicWalkInRequest(
            @NotBlank @Size(max = 2048) String proof,
            @NotBlank @Size(max = 120) String displayName,
            @NotBlank @Size(max = 20) String phone,
            CounterServiceType serviceType) { }

    public record ManualWalkInRequest(
            @NotBlank @Size(max = 120) String displayName,
            @NotBlank @Size(max = 20) String phone,
            CounterServiceType serviceType) { }

    public record CompleteTicketRequest(
            UUID visitId,
            @Size(max = 24) String reason) { }

    public record PublicTicketResponse(
            UUID entryId,
            LocalDate clinicDate,
            int queueNumber,
            String displayName,
            String phone,
            String serviceType,
            String status,
            String ticketToken,
            long aheadCount,
            Instant arrivedAt,
            Instant calledAt) { }

    public record CounterTicketItem(
            UUID entryId,
            LocalDate clinicDate,
            int queueNumber,
            TicketKind kind,
            String status,
            String displayName,
            String phone,
            String serviceType,
            UUID visitId,
            UUID appointmentId,
            UUID serviceOrderRoundId,
            Instant arrivedAt,
            Instant calledAt,
            Instant absentAt,
            Instant leftAt,
            String exitReason) { }

    public record CounterQueueListResponse(
            LocalDate clinicDate,
            List<CounterTicketItem> items,
            int page,
            int size,
            long totalElements,
            int totalPages) { }
}
