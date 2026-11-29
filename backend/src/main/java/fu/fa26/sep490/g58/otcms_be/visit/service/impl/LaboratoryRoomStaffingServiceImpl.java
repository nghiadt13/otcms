package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.LaboratoryRoomStaffingService;
import java.time.Clock;
import java.util.Collection;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class LaboratoryRoomStaffingServiceImpl implements LaboratoryRoomStaffingService {
    private final VisitRoomJpaRepository rooms;
    private final Clock clock;

    public LaboratoryRoomStaffingServiceImpl(VisitRoomJpaRepository rooms, Clock clock) {
        this.rooms = rooms;
        this.clock = clock;
    }

    @Override
    public Set<UUID> staffedRoomIds(Collection<UUID> roomIds) {
        if (roomIds == null || roomIds.isEmpty()) return Set.of();
        return Set.copyOf(rooms.findRoomIdsWithActiveLabTechnician(roomIds, clock.instant()));
    }
}
