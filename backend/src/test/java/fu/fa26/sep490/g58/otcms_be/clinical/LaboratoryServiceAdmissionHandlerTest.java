package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.LaboratoryServiceAdmissionHandler;
import fu.fa26.sep490.g58.otcms_be.visit.service.LaboratoryRoomQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.LaboratoryRoomStaffingService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LaboratoryServiceAdmissionHandlerTest {
    final UUID visit = UUID.randomUUID(), patient = UUID.randomUUID(), doctor = UUID.randomUUID();
    final UUID serviceId = UUID.randomUUID(), idleRoom = UUID.randomUUID(), staffedRoom = UUID.randomUUID();
    final Instant now = Instant.parse("2026-11-17T00:00:00Z");
    final ServiceOrderJpaEntity order = new ServiceOrderJpaEntity("LAB-1", UUID.randomUUID(), visit, patient, serviceId,
            "CBC", ClinicalServiceType.LABORATORY, doctor, "Reason", null, null, BigDecimal.TEN, now);
    final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
    final LaboratoryRoomQueryService rooms = mock(LaboratoryRoomQueryService.class);
    final LaboratoryRoomStaffingService staffing = mock(LaboratoryRoomStaffingService.class);
    final LaboratoryServiceAdmissionHandler handler = new LaboratoryServiceAdmissionHandler(orders, rooms, staffing,
            Clock.fixed(now, ZoneOffset.UTC));

    /** Automatic admission considers only laboratory rooms with a laboratory technician on shift. */
    @Test
    void automaticAdmissionConsidersOnlyStaffedLaboratoryRooms() {
        when(orders.findById(order.getId())).thenReturn(Optional.of(order));
        when(rooms.eligibleRooms(serviceId)).thenReturn(List.of(
                new LaboratoryRoomQueryService.Room(idleRoom, "LAB-1", "Phòng xét nghiệm 1"),
                new LaboratoryRoomQueryService.Room(staffedRoom, "LAB-2", "Phòng xét nghiệm 2")));
        when(staffing.staffedRoomIds(List.of(idleRoom, staffedRoom))).thenReturn(Set.of(staffedRoom));

        assertEquals(List.of(staffedRoom), handler.eligibleRoomIds(order.getId()));
    }

    /** With no staffed laboratory room nothing is admitted; the paid order waits for manual dispatch. */
    @Test
    void noStaffedLaboratoryRoomMeansNoAutomaticAdmission() {
        when(orders.findById(order.getId())).thenReturn(Optional.of(order));
        when(rooms.eligibleRooms(serviceId)).thenReturn(List.of(
                new LaboratoryRoomQueryService.Room(idleRoom, "LAB-1", "Phòng xét nghiệm 1")));
        when(staffing.staffedRoomIds(List.of(idleRoom))).thenReturn(Set.of());

        assertEquals(List.of(), handler.eligibleRoomIds(order.getId()));
    }
}
