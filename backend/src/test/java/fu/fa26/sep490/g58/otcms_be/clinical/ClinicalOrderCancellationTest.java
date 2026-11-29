package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderPaymentStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ClinicalOrderingRoundRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicServiceCatalogPort;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderCancellationBillingPort;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort.ExecutionStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort.ImagingExecution;
import fu.fa26.sep490.g58.otcms_be.clinical.service.VisitClinicalContextPort;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.ClinicalOrderPreparationService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.ClinicalOrderingServiceImpl;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.ClinicalOrderingTransactionService;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.dto.DiagnosticDtos.CancellationCause;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceQueueService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

/** BR-53 (2)(3), UC45 AF2: the doctor cancels an order that has no result, paid or not; a paid fee goes to billing. */
class ClinicalOrderCancellationTest {
    private static final Instant NOW = Instant.parse("2026-11-29T02:00:00Z");
    private final UUID visitId = UUID.randomUUID();
    private final UUID patientId = UUID.randomUUID();
    private final UUID doctorId = UUID.randomUUID();
    private final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
    private final VisitClinicalContextPort visits = mock(VisitClinicalContextPort.class);
    private final ClinicalOrderCancellationBillingPort billing = mock(ClinicalOrderCancellationBillingPort.class);
    private final ClinicalServiceOrderExecutionPort executions = mock(ClinicalServiceOrderExecutionPort.class);
    private final ServiceQueueService queue = mock(ServiceQueueService.class);
    private final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    private final ClinicalOrderingServiceImpl service;

    ClinicalOrderCancellationTest() {
        var beans = new StaticListableBeanFactory();
        beans.addBean("queue", queue);
        service = new ClinicalOrderingServiceImpl(new ClinicalOrderPreparationService(visits, mock(ClinicServiceCatalogPort.class)),
                mock(ClinicalOrderingTransactionService.class), orders, mock(ClinicalOrderingRoundRepository.class),
                Clock.fixed(NOW, ZoneOffset.UTC), guard, billing, executions, beans.getBeanProvider(ServiceQueueService.class));
        when(visits.getVisitContext(visitId)).thenReturn(new VisitClinicalContextPort.ClinicalVisitContext(
                visitId, patientId, doctorId, true));
        when(orders.save(any())).thenAnswer(call -> call.getArgument(0));
        when(executions.findForUpdate(any())).thenReturn(Optional.empty());
    }

    @Test
    void cancelsPaidUnresultedLabOrderAndBillingSettlesItBeforeTheGuard() {
        var order = order(ClinicalServiceType.LABORATORY, true);
        var result = service.cancelPendingPayment(order.getId(), doctorId, " Patient left before the blood draw ",
                CancellationCause.CLINIC_UNABLE);
        assertEquals(ServiceOrderStatus.CANCELLED, result.orderStatus());
        assertEquals(ServiceOrderPaymentStatus.PAID, result.paymentStatus());
        assertEquals("Patient left before the blood draw", order.getCancelReason());
        var sequence = inOrder(billing, guard, orders, queue);
        sequence.verify(billing).settleCancelledOrder(order.getId(), "Patient left before the blood draw");
        sequence.verify(guard).acquire();
        sequence.verify(orders).save(order);
        sequence.verify(queue).leave(order.getId());
        verify(executions, never()).cancel(any(), anyLong(), any(), any(), any(), any());
    }

    @Test
    void cancelsPaidImagingOrderWithoutDiagnosticRequestAndLeavesNoQueueWait() {
        var order = order(ClinicalServiceType.IMAGING, true);
        var result = service.cancelPendingPayment(order.getId(), doctorId, "Replaced by another order",
                CancellationCause.CLINIC_UNABLE);
        assertEquals(ServiceOrderStatus.CANCELLED, result.orderStatus());
        verify(billing).settleCancelledOrder(order.getId(), "Replaced by another order");
        verify(executions, never()).cancel(any(), anyLong(), any(), any(), any(), any());
        verify(queue).leave(order.getId());
    }

    @Test
    void cancelsPendingImagingRequestWithItsOrderAsClinicUnable() {
        var order = order(ClinicalServiceType.IMAGING, true);
        when(executions.findForUpdate(order.getId())).thenReturn(Optional.of(
                request(order.getId(), ExecutionStatus.PENDING, 3)));
        when(executions.cancel(eq(order.getId()), eq(3L), eq("CLINIC_UNABLE"), eq("Changed order"),
                startsWith("doctor-order-cancel:"), anyString())).thenReturn(1);
        var result = service.cancelPendingPayment(order.getId(), doctorId, "Changed order", CancellationCause.CLINIC_UNABLE);
        assertEquals(ServiceOrderStatus.CANCELLED, result.orderStatus());
        verify(billing).settleCancelledOrder(order.getId(), "Changed order");
        verify(queue).leave(order.getId());
    }

    @Test
    void patientDeclinedIsRecordedOnThePendingRequestAndBillingStillSettlesThePaidFee() {
        var order = order(ClinicalServiceType.IMAGING, true);
        when(executions.findForUpdate(order.getId())).thenReturn(Optional.of(
                request(order.getId(), ExecutionStatus.PENDING, 5)));
        when(executions.cancel(eq(order.getId()), eq(5L), eq("PATIENT_DECLINED"), eq("Patient refused the scan"),
                startsWith("doctor-order-cancel:"), anyString())).thenReturn(1);
        var result = service.cancelPendingPayment(order.getId(), doctorId, "Patient refused the scan",
                CancellationCause.PATIENT_DECLINED);
        assertEquals(ServiceOrderStatus.CANCELLED, result.orderStatus());
        verify(executions).cancel(eq(order.getId()), eq(5L), eq("PATIENT_DECLINED"), eq("Patient refused the scan"),
                startsWith("doctor-order-cancel:"), anyString());
        verify(billing).settleCancelledOrder(order.getId(), "Patient refused the scan");
        verify(queue).leave(order.getId());
    }

    @Test
    void absentCauseIsRecordedAsClinicUnableAsBefore() {
        var order = order(ClinicalServiceType.IMAGING, true);
        when(executions.findForUpdate(order.getId())).thenReturn(Optional.of(
                request(order.getId(), ExecutionStatus.PENDING, 6)));
        when(executions.cancel(eq(order.getId()), eq(6L), eq("CLINIC_UNABLE"), eq("Replaced"),
                startsWith("doctor-order-cancel:"), anyString())).thenReturn(1);
        service.cancelPendingPayment(order.getId(), doctorId, "Replaced", null);
        verify(executions).cancel(eq(order.getId()), eq(6L), eq("CLINIC_UNABLE"), eq("Replaced"),
                startsWith("doctor-order-cancel:"), anyString());
    }

    @Test
    void unpaidOrderIsSettledByBillingForEitherCauseAndNoImagingRequestIsTouched() {
        var order = order(ClinicalServiceType.LABORATORY, false);
        var result = service.cancelPendingPayment(order.getId(), doctorId, "Patient declined the blood draw",
                CancellationCause.PATIENT_DECLINED);
        assertEquals(ServiceOrderStatus.CANCELLED, result.orderStatus());
        assertEquals(ServiceOrderPaymentStatus.PENDING_PAYMENT, result.paymentStatus());
        verify(billing).settleCancelledOrder(order.getId(), "Patient declined the blood draw");
        verify(executions, never()).cancel(any(), anyLong(), any(), any(), any(), any());
    }

    @Test
    void startedImagingRequestCannotBeCancelledAndTheOrderStaysOpen() {
        var order = order(ClinicalServiceType.IMAGING, true);
        when(executions.findForUpdate(order.getId())).thenReturn(Optional.of(
                request(order.getId(), ExecutionStatus.IN_PROGRESS, 2)));
        assertEquals("MSG-42", assertThrows(ClinicalOperationException.class,
                () -> service.cancelPendingPayment(order.getId(), doctorId, "Patient left", CancellationCause.CLINIC_UNABLE)).code());
        assertEquals(ServiceOrderStatus.ORDERED, order.getOrderStatus());
        verify(executions, never()).cancel(any(), anyLong(), any(), any(), any(), any());
        verify(orders, never()).save(any());
        verifyNoInteractions(queue);
    }

    @Test
    void requestChangedMeanwhileRefusesTheCancelInsteadOfOverwritingIt() {
        var order = order(ClinicalServiceType.IMAGING, true);
        when(executions.findForUpdate(order.getId())).thenReturn(Optional.of(
                request(order.getId(), ExecutionStatus.PENDING, 4)));
        when(executions.cancel(eq(order.getId()), eq(4L), anyString(), anyString(), anyString(), anyString())).thenReturn(0);
        assertEquals("MSG-42", assertThrows(ClinicalOperationException.class,
                () -> service.cancelPendingPayment(order.getId(), doctorId, "Patient left", CancellationCause.CLINIC_UNABLE)).code());
        verify(orders, never()).save(any());
        verifyNoInteractions(queue);
    }

    @Test
    void orderWithAResultCannotBeCancelledAndNothingIsTouched() {
        var order = order(ClinicalServiceType.LABORATORY, true);
        order.markResult(NOW);
        assertEquals("MSG-42", assertThrows(ClinicalOperationException.class,
                () -> service.cancelPendingPayment(order.getId(), doctorId, "Patient left", CancellationCause.PATIENT_DECLINED)).code());
        verifyNoInteractions(billing, guard, executions, queue);
    }

    @Test
    void unpaidOrderIsCancelledAndBillingDecidesItsFee() {
        var order = order(ClinicalServiceType.LABORATORY, false);
        var result = service.cancelPendingPayment(order.getId(), doctorId, "Duplicate request", CancellationCause.CLINIC_UNABLE);
        assertEquals(ServiceOrderStatus.CANCELLED, result.orderStatus());
        assertEquals(ServiceOrderPaymentStatus.PENDING_PAYMENT, result.paymentStatus());
        verify(billing).settleCancelledOrder(order.getId(), "Duplicate request");
    }

    @Test
    void onlyTheRequestingDoctorMayCancel() {
        var order = order(ClinicalServiceType.LABORATORY, true);
        assertEquals("MSG-40", assertThrows(ClinicalOperationException.class,
                () -> service.cancelPendingPayment(order.getId(), UUID.randomUUID(), "Patient left", CancellationCause.CLINIC_UNABLE)).code());
        verifyNoInteractions(billing, guard, queue);
    }

    @Test
    void blankReasonIsRejectedBeforeAnyWrite() {
        var order = order(ClinicalServiceType.LABORATORY, true);
        assertEquals("MSG-39", assertThrows(ClinicalOperationException.class,
                () -> service.cancelPendingPayment(order.getId(), doctorId, " ", CancellationCause.CLINIC_UNABLE)).code());
        verifyNoInteractions(billing, guard, queue);
    }

    private ServiceOrderJpaEntity order(ClinicalServiceType type, boolean paid) {
        var order = new ServiceOrderJpaEntity("SO-" + UUID.randomUUID(), UUID.randomUUID(), visitId, patientId,
                UUID.randomUUID(), type == ClinicalServiceType.IMAGING ? "X-Ray Knee" : "CBC", type, doctorId,
                "Knee pain", null, null, new BigDecimal("450.00"), NOW);
        if (paid) order.markPaid(NOW);
        when(orders.findById(order.getId())).thenReturn(Optional.of(order));
        return order;
    }

    /** Dispatched imaging request: the 28-argument view without the DICOM identity fields. */
    private ImagingExecution request(UUID orderId, ExecutionStatus status, long version) {
        return new ImagingExecution(orderId, visitId, patientId, doctorId, UUID.randomUUID(), UUID.randomUUID(),
                "MRI", "KNEE", "Pain", status, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, version, NOW, NOW);
    }
}
