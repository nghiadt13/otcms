package fu.fa26.sep490.g58.otcms_be.visit.service;

import java.util.Collection;
import java.util.Set;
import java.util.UUID;

/** Laboratory rooms that have a laboratory technician on an active work shift now (R4-04, R4-20; the imaging rule). */
public interface LaboratoryRoomStaffingService {
    /** The given rooms that have such a technician on shift at the current instant. */
    Set<UUID> staffedRoomIds(Collection<UUID> roomIds);
}
