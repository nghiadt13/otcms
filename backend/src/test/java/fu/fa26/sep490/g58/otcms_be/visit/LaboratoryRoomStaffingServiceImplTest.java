package fu.fa26.sep490.g58.otcms_be.visit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.LaboratoryRoomStaffingServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LaboratoryRoomStaffingServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-11-17T02:00:00Z");
    private final StaffRoomAssignmentQueryService staff = mock(StaffRoomAssignmentQueryService.class);
    private final LaboratoryRoomStaffingServiceImpl service = new LaboratoryRoomStaffingServiceImpl(staff,
            Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void reportsOnlyRoomsStaffedAtTheCurrentInstant() {
        var staffed = UUID.randomUUID();
        var idle = UUID.randomUUID();
        when(staff.roomsWithActiveLabTechnician(List.of(staffed, idle), NOW)).thenReturn(Set.of(staffed));

        assertEquals(Set.of(staffed), service.staffedRoomIds(List.of(staffed, idle)));
    }

    @Test
    void noRoomsMeansNoQuery() {
        assertEquals(Set.of(), service.staffedRoomIds(List.of()));
        verifyNoInteractions(staff);
    }
}
