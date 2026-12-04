package fu.fa26.sep490.g58.otcms_be.visit.service;

import java.util.UUID;
import java.util.List;
import java.time.Instant;

/** Visit-owned decisions and queue mutation for an administrator's doctor duty transfer. */
public interface VisitDutyTransferService {
    enum Disposition { NO_VISIT, WAITING, CONTINUE, BLOCKED }

    record VisitDutyTransferState(UUID visitId, Disposition disposition, String reason) { }
    record OngoingCalledVisit(UUID visitId, UUID appointmentId, Instant startsAt) { }

    VisitDutyTransferState inspect(UUID appointmentId, UUID sourceDoctorId);

    /** Currently called or started visits, including those beyond their planned appointment end. */
    List<OngoingCalledVisit> findOngoingCalledVisits(UUID sourceDoctorId, Instant from, Instant to);

    /** Lock a room and its queues before checking whether a patient is being attended there. */
    boolean lockAndHasActiveRoomUse(UUID roomId);

    /** Requires the caller's transaction and coordination guard; revalidates before writing. */
    void transferWaiting(UUID appointmentId, UUID sourceDoctorId, UUID targetDoctorId, UUID targetRoomId);
}
