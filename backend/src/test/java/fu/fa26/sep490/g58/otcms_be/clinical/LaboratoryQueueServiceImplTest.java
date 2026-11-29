package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.billing.service.ClinicalRoundPaymentTimeQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ClinicalOrderingRoundJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ClinicalOrderingRoundRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.LaboratoryQueueServiceImpl;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientClinicalIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC46: the laboratory technician's today list shows the paid lab orders of the room, never a cancelled order. */
class LaboratoryQueueServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-11-29T03:00:00Z");
    private final UUID account = UUID.randomUUID();
    private final UUID room = UUID.randomUUID();
    private final UUID visitId = UUID.randomUUID();
    private final UUID patientId = UUID.randomUUID();
    private final UUID doctorId = UUID.randomUUID();
    private final UUID roundId = UUID.randomUUID();
    private final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
    private final ClinicalOrderingRoundRepository rounds = mock(ClinicalOrderingRoundRepository.class);
    private final StaffRoomAssignmentQueryService assignments = mock(StaffRoomAssignmentQueryService.class);
    private final ClinicalRoundPaymentTimeQueryService payments = mock(ClinicalRoundPaymentTimeQueryService.class);
    private final PatientClinicalIdentityQueryService patients = mock(PatientClinicalIdentityQueryService.class);
    private final LaboratoryQueueServiceImpl service = new LaboratoryQueueServiceImpl(orders, rounds, assignments,
            payments, patients, Clock.fixed(NOW, ZoneOffset.UTC));
    private final AuthenticatedAccount technician = new AuthenticatedAccount(account, AccountRole.LAB_TECHNICIAN, null);

    @Test
    void todayListLeavesOutACancelledOrderEvenWhileItsLabRowIsStillAssigned() {
        var active = paidLabOrder();
        var cancelled = paidLabOrder();
        cancelled.cancel("Patient left before the blood draw", NOW);
        stubAssignments(List.of(labRow(active.getId()), labRow(cancelled.getId())), List.of(active, cancelled));

        var items = service.today(technician);

        assertEquals(List.of(active.getOrderCode()), items.stream().map(item -> item.code()).toList());
        assertEquals("ORDERED", items.getFirst().orderStatus());
        verify(payments).confirmedPaymentTimes(List.of(roundId));
    }

    @Test
    void todayListIsEmptyWhenEveryAssignedOrderOfTheRoomIsCancelled() {
        var cancelled = paidLabOrder();
        cancelled.cancel("Duplicate", NOW);
        stubAssignments(List.of(labRow(cancelled.getId())), List.of(cancelled));

        assertTrue(service.today(technician).isEmpty());
        verifyNoInteractions(patients, payments);
    }

    private ServiceOrderJpaEntity paidLabOrder() {
        var order = new ServiceOrderJpaEntity("SO-" + UUID.randomUUID(), roundId, visitId, patientId, UUID.randomUUID(),
                "CBC", ClinicalServiceType.LABORATORY, doctorId, "Fatigue", null, null, new BigDecimal("450.00"), NOW);
        order.markPaid(NOW);
        return order;
    }

    private ServiceOrderRepository.LaboratoryQueueRow labRow(UUID orderId) {
        var row = mock(ServiceOrderRepository.LaboratoryQueueRow.class);
        when(row.getOrderId()).thenReturn(orderId);
        when(row.getRoomId()).thenReturn(room);
        when(row.getLabStatus()).thenReturn("ASSIGNED");
        return row;
    }

    private void stubAssignments(List<ServiceOrderRepository.LaboratoryQueueRow> rows, List<ServiceOrderJpaEntity> found) {
        when(assignments.isLabTechnicianAssigned(eq(account), eq(room), any())).thenReturn(true);
        when(orders.findLaboratoryAssignments(any(), any())).thenReturn(rows);
        when(orders.findAllById(any())).thenReturn(found);
        when(rounds.findAllById(any())).thenReturn(List.of(new ClinicalOrderingRoundJpaEntity(roundId, visitId, 1,
                doctorId, NOW)));
    }
}
