package fu.fa26.sep490.g58.otcms_be.visit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.auth.service.ReceptionistAccountAccessService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderRoomService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderRoomService.OrderRoom;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitLifecycleRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.ImagingRoomQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.LaboratoryRoomStaffingService;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.ServiceOrderRoomTransferServiceImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.VisitAuditRecorder;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ServiceOrderRoomTransferLabStaffingTest {
    private static final Instant NOW = Instant.parse("2026-11-17T02:00:00Z");
    private final UUID orderId = UUID.randomUUID(), visitId = UUID.randomUUID(), serviceId = UUID.randomUUID();
    private final UUID currentRoom = UUID.randomUUID(), targetRoom = UUID.randomUUID(), account = UUID.randomUUID();
    private final AuthenticatedAccount receptionist = new AuthenticatedAccount(account, AccountRole.RECEPTIONIST,
            UUID.randomUUID());

    private final ReceptionistAccountAccessService receptionists = mock(ReceptionistAccountAccessService.class);
    private final ClinicalServiceOrderRoomService orderRooms = mock(ClinicalServiceOrderRoomService.class);
    private final ClinicVisitJpaRepository visits = mock(ClinicVisitJpaRepository.class);
    private final VisitRoomJpaRepository rooms = mock(VisitRoomJpaRepository.class);
    private final LaboratoryRoomStaffingService labStaffing = mock(LaboratoryRoomStaffingService.class);
    private final VisitLifecycleRepository lifecycle = mock(VisitLifecycleRepository.class);
    private final ServiceOrderRoomTransferServiceImpl service = new ServiceOrderRoomTransferServiceImpl(receptionists,
            mock(CoordinationGuardService.class), orderRooms, visits, rooms, mock(ImagingRoomQueueService.class),
            labStaffing, lifecycle, mock(VisitAuditRecorder.class), Clock.fixed(NOW, ZoneOffset.UTC));

    /** Open visit, a laboratory order in {@code currentRoom}, and a target laboratory room that supports the service. */
    private void laboratoryOrderInRoom() {
        when(receptionists.isActiveReceptionistAccount(account)).thenReturn(true);
        when(orderRooms.lockForTransfer(orderId)).thenReturn(Optional.of(
                new OrderRoom(orderId, visitId, serviceId, "LABORATORY", null, currentRoom, true)));
        var visit = mock(ClinicVisitJpaEntity.class);
        when(visit.getStatus()).thenReturn("OPEN");
        when(visits.findById(visitId)).thenReturn(Optional.of(visit));
        var target = mock(VisitRoomJpaEntity.class);
        when(target.isActive()).thenReturn(true);
        when(target.getSupportedServiceIds()).thenReturn(Set.of(serviceId));
        when(target.getCapabilities()).thenReturn(Set.of("LAB_ROOM"));
        when(rooms.findById(targetRoom)).thenReturn(Optional.of(target));
        when(rooms.findByIdForUpdate(any())).thenReturn(Optional.of(target));
    }

    /** A laboratory order moved into a laboratory room with no laboratory technician on shift is refused (409 MSG-42). */
    @Test
    void laboratoryOrderCannotMoveIntoRoomWithoutTechnicianOnShift() {
        laboratoryOrderInRoom();
        when(labStaffing.staffedRoomIds(List.of(targetRoom))).thenReturn(Set.of());

        var refused = assertThrows(VisitOperationException.class,
                () -> service.transfer(orderId, targetRoom, "Phòng bận", receptionist, "corr-1"));

        assertEquals("MSG-42", refused.code());
        verify(orderRooms, never()).changeRoom(any(), any());
    }

    @Test
    void laboratoryOrderMovesIntoStaffedLaboratoryRoom() {
        laboratoryOrderInRoom();
        when(labStaffing.staffedRoomIds(List.of(targetRoom))).thenReturn(Set.of(targetRoom));
        when(orderRooms.changeRoom(orderId, targetRoom)).thenReturn(true);

        service.transfer(orderId, targetRoom, "Phòng bận", receptionist, "corr-2");

        verify(orderRooms).changeRoom(orderId, targetRoom);
    }
}
