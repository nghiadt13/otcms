package fu.fa26.sep490.g58.otcms_be.visit;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.billing.service.BillingQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderQueueService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderQueueService.QueueOrder;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ServiceQueueRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceAdmissionHandler;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.ServiceQueueServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ServiceQueueNoAutoAdmitWithoutStaffedRoomTest {
    private static final Instant NOW = Instant.parse("2026-11-17T02:00:00Z");
    private final UUID orderId = UUID.randomUUID(), visitId = UUID.randomUUID();

    private final ClinicalServiceOrderQueueService orders = mock(ClinicalServiceOrderQueueService.class);
    private final BillingQueryService billing = mock(BillingQueryService.class);
    private final ServiceAdmissionHandler laboratory = mock(ServiceAdmissionHandler.class);
    private final ServiceQueueRepository queue = mock(ServiceQueueRepository.class);
    private final ClinicVisitJpaRepository visits = mock(ClinicVisitJpaRepository.class);
    private final VisitRoomJpaRepository rooms = mock(VisitRoomJpaRepository.class);
    private final ServiceQueueServiceImpl service = new ServiceQueueServiceImpl(orders, billing, List.of(laboratory),
            queue, visits, rooms, mock(AppointmentBookingProperties.class), Clock.fixed(NOW, ZoneOffset.UTC));

    /** A paid laboratory order with no staffed laboratory room is not auto-admitted; reception dispatches it. */
    @Test
    void paidOrderWithoutStaffedLaboratoryRoomStaysUnassignedAndUnqueued() {
        var paidLab = new QueueOrder(orderId, "LAB-1", visitId, UUID.randomUUID(), UUID.randomUUID(), "CBC",
                "LABORATORY", null, null, null, null, "ORDERED", "UNPAID", null, null, NOW);
        var visit = mock(ClinicVisitJpaEntity.class);
        when(visit.getStatus()).thenReturn("OPEN");
        when(orders.find(orderId)).thenReturn(Optional.of(paidLab));
        when(laboratory.supports("LABORATORY")).thenReturn(true);
        when(billing.isServiceOrderPaid(orderId)).thenReturn(true);
        when(visits.findByIdForUpdate(visitId)).thenReturn(Optional.of(visit));
        when(laboratory.eligibleRoomIds(orderId)).thenReturn(List.of());

        service.admitPaidOrder(orderId);

        verify(orders).markPaid(orderId);
        verify(laboratory, never()).assignRoom(any(), any());
        verify(queue, never()).save(any(QueueEntryJpaEntity.class));
    }
}
