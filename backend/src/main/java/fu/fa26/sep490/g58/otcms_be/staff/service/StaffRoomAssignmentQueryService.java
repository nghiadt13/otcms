package fu.fa26.sep490.g58.otcms_be.staff.service;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Trusted responsibility evidence from existing V040 work shifts. Does not grant imaging mutation rights. */
public interface StaffRoomAssignmentQueryService {
    record ResponsibleStaff(String fullName, String role) { }

    Map<UUID, List<ResponsibleStaff>> currentResponsibleStaff(Collection<UUID> roomIds, Instant at);

    java.util.Set<UUID> roomsWithActiveImagingTechnician(java.util.Collection<UUID> roomIds, Instant at);

    java.util.Set<UUID> roomsWithActiveLabTechnician(java.util.Collection<UUID> roomIds, Instant at);

    boolean isImagingTechnicianAssigned(UUID accountId, UUID roomId, Instant at);

    boolean isLabTechnicianAssigned(UUID accountId, UUID roomId, Instant at);

    boolean hasActiveLabShift(UUID accountId, Instant at);

    boolean hasActiveReceptionShift(UUID accountId, Instant at);

    java.util.Set<UUID> assignedRoomIdsInWindow(UUID accountId, Instant from, Instant to);
}
