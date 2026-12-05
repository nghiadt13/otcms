package fu.fa26.sep490.g58.otcms_be.visit.service;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.visit.model.RoomOccupancy;
import java.util.UUID;

public interface RoomOccupancyQueryService {
    /** Current, distinct patients in a receptionist-visible room. */
    RoomOccupancy current(UUID roomId, AuthenticatedAccount actor);
}
