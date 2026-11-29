package fu.fa26.sep490.g58.otcms_be.diagnostic;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.diagnostic.ImagingExecutionTestFixtures.Row;
import fu.fa26.sep490.g58.otcms_be.diagnostic.integration.ClinicalImagingOrderPort;
import fu.fa26.sep490.g58.otcms_be.diagnostic.integration.DiagnosticPortModels.VisitEvidence;
import fu.fa26.sep490.g58.otcms_be.diagnostic.integration.ImagingServiceCatalogPort;
import fu.fa26.sep490.g58.otcms_be.diagnostic.integration.RoomReservationPort;
import fu.fa26.sep490.g58.otcms_be.diagnostic.integration.VisitDiagnosticReadPort;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.DiagnosticActor;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.dto.DiagnosticDtos.CancellationCause;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.entity.enums.DiagnosticRequestStatus;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.impl.DiagnosticAuthorizationPolicyImpl;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.impl.DiagnosticRequestServiceImpl;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.impl.DiagnosticTransitionPolicyImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.ImagingRoomQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceOrderRoomTransferService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceQueueService;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

/** BR-53 (3): a paid imaging order cancelled during the visit goes to billing, whatever the cause. */
class DiagnosticCancellationRefundTest {
    final UUID id = UUID.randomUUID(), visit = UUID.randomUUID(), patient = UUID.randomUUID(), doctor = UUID.randomUUID(),
            serviceId = UUID.randomUUID(), room = UUID.randomUUID();
    final ClinicalServiceOrderExecutionPort requests = mock(ClinicalServiceOrderExecutionPort.class);
    final ClinicalImagingOrderPort orders = mock(ClinicalImagingOrderPort.class);
    final VisitDiagnosticReadPort visits = mock(VisitDiagnosticReadPort.class);
    final ServiceQueueService queue = mock(ServiceQueueService.class);
    final BillingRefundService billing = mock(BillingRefundService.class);
    final Row row = new Row(id, visit, patient, doctor, serviceId, room, "MRI", "KNEE", "Pain",
            DiagnosticRequestStatus.PENDING, null, null, null);
    DiagnosticRequestServiceImpl service;

    @BeforeEach void setup() {
        row.setCreatedAt(Instant.EPOCH);
        var beans = new StaticListableBeanFactory();
        beans.addBean("visit", visits);
        beans.addBean("orders", orders);
        beans.addBean("queue", queue);
        beans.addBean("billing", billing);
        service = new DiagnosticRequestServiceImpl(requests, mock(AuditLogWriter.class),
                new DiagnosticAuthorizationPolicyImpl(new DiagnosticTransitionPolicyImpl()),
                beans.getBeanProvider(VisitDiagnosticReadPort.class), beans.getBeanProvider(RoomReservationPort.class),
                beans.getBeanProvider(ImagingServiceCatalogPort.class), beans.getBeanProvider(ClinicalImagingOrderPort.class),
                beans.getBeanProvider(ImagingRoomQueueService.class), beans.getBeanProvider(ServiceOrderRoomTransferService.class),
                beans.getBeanProvider(ServiceQueueService.class), beans.getBeanProvider(BillingRefundService.class));
        when(requests.find(id)).thenAnswer(ignored -> Optional.of(ImagingExecutionTestFixtures.execution(row)));
        when(requests.findForUpdate(id)).thenAnswer(ignored -> Optional.of(ImagingExecutionTestFixtures.execution(row)));
        when(requests.cancel(eq(id), anyLong(), any(), any(), any(), any())).thenAnswer(call -> {
            row.setStatus(DiagnosticRequestStatus.CANCELLED);
            return 1;
        });
        when(visits.requireImagingOrderEligibility(eq(visit), any())).thenReturn(new VisitEvidence(visit, patient, doctor, true, true, true));
    }

    @Test void patientDeclinedGoesThroughBillingWhichRefundsAPaidFeeAndVoidsAnUnpaidOne() {
        service.cancel(DiagnosticActor.user(doctor, AccountRole.DOCTOR), id, "decline", 0,
                CancellationCause.PATIENT_DECLINED, "Patient declined", "corr-declined");
        assertEquals(DiagnosticRequestStatus.CANCELLED, row.getStatus());
        verify(billing).requestRefundForServiceOrder(id, "Patient declined");
        verify(billing, never()).voidUnpaidServiceOrder(any());
        verify(orders).cancelOrderIfOpen(id, "Patient declined");
        verify(queue).leave(id);
    }

    @Test void clinicUnableStillRequestsTheRefundOfAPaidFee() {
        service.cancel(DiagnosticActor.user(doctor, AccountRole.DOCTOR), id, "unable", 0,
                CancellationCause.CLINIC_UNABLE, "Scanner down", "corr-unable");
        verify(billing).requestRefundForServiceOrder(id, "Scanner down");
        verify(billing, never()).voidUnpaidServiceOrder(any());
    }
}
