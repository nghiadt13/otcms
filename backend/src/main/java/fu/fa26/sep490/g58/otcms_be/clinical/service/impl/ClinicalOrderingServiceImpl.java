package fu.fa26.sep490.g58.otcms_be.clinical.service.impl;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalVisitStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ClinicalOrderingRoundRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderingService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort.ExecutionStatus;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.dto.DiagnosticDtos.CancellationCause;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceQueueService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ClinicalOrderingServiceImpl implements ClinicalOrderingService {
    private final fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService guard;
    private final ClinicalOrderPreparationService preparation;
    private final ClinicalOrderingTransactionService writer;
    private final ServiceOrderRepository orders;
    private final ClinicalOrderingRoundRepository rounds;
    private final Clock clock;
    private final fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderCancellationBillingPort cancellationBilling;
    private final ClinicalServiceOrderExecutionPort executions;
    // Lazy: ImagingServiceAdmissionHandler depends on ClinicalOrderingService, so a direct reference would be circular.
    private final ObjectProvider<ServiceQueueService> serviceQueue;
    /** Looked up lazily: the result-review service depends on this service, so it cannot be injected directly (as imaging does). */
    private final ObjectProvider<fu.fa26.sep490.g58.otcms_be.visit.service.ResultReviewQueueService> resultReview;

    public ClinicalOrderingServiceImpl(ClinicalOrderPreparationService preparation,
            ClinicalOrderingTransactionService writer, ServiceOrderRepository orders, ClinicalOrderingRoundRepository rounds,
            Clock clock, fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService guard,
            fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderCancellationBillingPort cancellationBilling,
            ClinicalServiceOrderExecutionPort executions, ObjectProvider<ServiceQueueService> serviceQueue) {
        this(preparation, writer, orders, rounds, clock, guard, cancellationBilling, executions, serviceQueue, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ClinicalOrderingServiceImpl(ClinicalOrderPreparationService preparation,
            ClinicalOrderingTransactionService writer, ServiceOrderRepository orders, ClinicalOrderingRoundRepository rounds,
            Clock clock, fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService guard,
            fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderCancellationBillingPort cancellationBilling,
            ClinicalServiceOrderExecutionPort executions, ObjectProvider<ServiceQueueService> serviceQueue,
            ObjectProvider<fu.fa26.sep490.g58.otcms_be.visit.service.ResultReviewQueueService> resultReview) {
        this.resultReview = resultReview;
        this.guard = guard;
        this.preparation = preparation;
        this.writer = writer;
        this.orders = orders;
        this.rounds = rounds;
        this.clock = clock;
        this.cancellationBilling = cancellationBilling;
        this.executions = executions;
        this.serviceQueue = serviceQueue;
    }

    @Override
    @Transactional
    public SubmitRoundResult submit(SubmitRound command) {
        if (command == null) throw new ClinicalOperationException("MSG-39");
        guard.acquire();
        var context = preparation.requireCurrentCare(command.visitId(), command.doctorId());
        var snapshots = preparation.prepare(command.orders(), false);
        var round = writer.createRound(command.visitId(), context.patientId(), command.doctorId(), snapshots);
        // Legacy compatibility fields only: Visit lifecycle is OPEN/CLOSED; coordination is separate.
        return new SubmitRoundResult(round, ClinicalVisitStatus.OTHER, false);
    }

    @Override
    @Transactional(readOnly = true)
    public OrderView getImagingOrder(UUID orderId) {
        var order = orders.findById(orderId).orElseThrow(() -> new ClinicalOperationException("MSG-04"));
        if (order.getServiceType() != ClinicalServiceType.IMAGING
                || order.getOrderStatus() == ServiceOrderStatus.CANCELLED) {
            throw new ClinicalOperationException("MSG-08");
        }
        return view(order);
    }

    @Override
    @Transactional
    public void markImagingResultAvailable(UUID orderId) {
        var order = orders.findById(orderId).orElseThrow(() -> new ClinicalOperationException("MSG-04"));
        if (order.getServiceType() != ClinicalServiceType.IMAGING) throw new ClinicalOperationException("MSG-08");
        try {
            order.markResult(clock.instant());
        } catch (IllegalStateException exception) {
            throw new ClinicalOperationException("MSG-08");
        }
        orders.save(order);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isLatestRoundReadyForReview(UUID visitId) {
        // R4-15 (BR-30, UC45): one ordering decision sent as imaging and laboratory becomes two rounds, so readiness
        // covers every non-cancelled order of the visit, not only the latest round.
        List<ServiceOrderJpaEntity> effective = orders.findByVisitId(visitId).stream()
                .filter(order -> order.getOrderStatus() != ServiceOrderStatus.CANCELLED).toList();
        return !effective.isEmpty()
                && effective.stream().allMatch(order -> order.getOrderStatus() == ServiceOrderStatus.RESULTS_AVAILABLE);
    }

    @Override
    @Transactional
    public OrderView cancel(UUID orderId, String reason) {
        if (reason == null || reason.isBlank()) throw new ClinicalOperationException("MSG-08");
        guard.acquire();
        var order = orders.findById(orderId).orElseThrow(() -> new ClinicalOperationException("MSG-04"));
        try {
            order.cancel(reason, clock.instant());
        } catch (IllegalStateException exception) {
            throw new ClinicalOperationException("MSG-08");
        }
        return view(orders.save(order));
    }

    @Override
    @Transactional
    public OrderView cancelPendingPayment(UUID orderId, UUID doctorId, String reason, CancellationCause cause) {
        if (reason == null || reason.isBlank()) throw new ClinicalOperationException("MSG-39");
        var initial = orders.findById(orderId).orElseThrow(() -> new ClinicalOperationException("MSG-41"));
        if (!doctorId.equals(initial.getRequestingDoctorId())) throw new ClinicalOperationException("MSG-40");
        // BR-53 (2), UC45 AF2: the doctor may cancel an order that has no result yet, paid or not.
        if (initial.getOrderStatus() != ServiceOrderStatus.ORDERED) throw new ClinicalOperationException("MSG-42");
        String cleanReason = reason.trim();
        // Billing locks invoice/items before the shared coordination guard, matching payment settlement.
        // BR-53 (3): an unpaid fee is voided; a paid fee becomes REFUND_PENDING whatever the reason.
        cancellationBilling.settleCancelledOrder(orderId, cleanReason);
        guard.acquire();
        var order = orders.findById(orderId).orElseThrow(() -> new ClinicalOperationException("MSG-41"));
        if (!doctorId.equals(order.getRequestingDoctorId())) throw new ClinicalOperationException("MSG-40");
        preparation.requireCurrentCare(order.getVisitId(), doctorId);
        if (order.getOrderStatus() != ServiceOrderStatus.ORDERED) throw new ClinicalOperationException("MSG-42");
        // Cause is optional: an absent cause keeps the old meaning, the clinic's fault (CLINIC_UNABLE).
        cancelUnstartedImagingRequest(orderId, cleanReason, cause == null ? CancellationCause.CLINIC_UNABLE : cause);
        order.cancel(cleanReason, clock.instant());
        var cancelled = view(orders.save(order));
        // The patient leaves the room queue; the next paid order of the visit takes its place.
        serviceQueue.getObject().leave(orderId);
        return cancelled;
    }

    /**
     * A dispatched imaging request that nobody has started is cancelled together with its order. A started one
     * (IN_PROGRESS) is not, because the diagnostic cancel takes PENDING requests only. An order without a request
     * (laboratory, or imaging not yet assigned to a room) has nothing to cancel here.
     */
    private void cancelUnstartedImagingRequest(UUID orderId, String reason, CancellationCause cause) {
        var request = executions.findForUpdate(orderId).orElse(null);
        if (request == null) return;
        if (request.status() != ExecutionStatus.PENDING) throw new ClinicalOperationException("MSG-42");
        // This endpoint takes no Idempotency-Key, so every cancel gets its own replay key.
        String key = "doctor-order-cancel:" + UUID.randomUUID();
        // The cause is recorded on the request; billing above is the same for PATIENT_DECLINED and CLINIC_UNABLE.
        if (executions.cancel(orderId, request.executionVersion(), cause.name(), reason, key, sha256(reason)) != 1) {
            throw new ClinicalOperationException("MSG-42");
        }
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private OrderView view(ServiceOrderJpaEntity order) {
        return new OrderView(order.getId(), order.getOrderCode(), order.getVisitId(), order.getPatientId(),
                order.getOrderingRoundId(), order.getServiceId(), order.getServiceNameSnapshot(),
                order.getServiceType(), order.getRequestingDoctorId(), order.getClinicalReason(), order.getBodyArea(),
                order.getInstructions(), order.getPriceSnapshot(), order.getOrderStatus(), order.getPaymentStatus());
    }
}
