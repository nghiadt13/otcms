package fu.fa26.sep490.g58.otcms_be.visit.model.dto.response;

import java.util.List;
import java.util.UUID;

public record RoomOccupancyResponse(
        UUID roomId,
        int count,
        List<Occupant> occupants,
        int waitingCount,
        List<Occupant> waiting) {
    public RoomOccupancyResponse {
        occupants = List.copyOf(occupants);
        waiting = waiting == null ? List.of() : List.copyOf(waiting);
    }

    public record Occupant(UUID patientProfileId, String fullName, Integer queueNumber, String stage, String status) { }
}
