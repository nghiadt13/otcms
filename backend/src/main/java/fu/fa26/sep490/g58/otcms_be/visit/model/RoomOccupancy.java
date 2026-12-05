package fu.fa26.sep490.g58.otcms_be.visit.model;

import java.util.List;
import java.util.UUID;

/** Patients currently called/served in a room and patients waiting in its queue. */
public record RoomOccupancy(List<Occupant> occupants, List<Occupant> waiting) {
    public RoomOccupancy {
        occupants = List.copyOf(occupants);
        waiting = waiting == null ? List.of() : List.copyOf(waiting);
    }

    public RoomOccupancy(List<Occupant> occupants) {
        this(occupants, List.of());
    }

    public record Occupant(UUID patientProfileId, String fullName, Integer queueNumber, String stage, String status) { }
}
