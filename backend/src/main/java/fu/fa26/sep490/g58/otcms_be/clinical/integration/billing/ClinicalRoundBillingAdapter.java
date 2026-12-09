package fu.fa26.sep490.g58.otcms_be.clinical.integration.billing;

import fu.fa26.sep490.g58.otcms_be.billing.integration.ClinicalRoundBillingPort;
import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderPaymentStatus;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ClinicalOrderingRoundRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.security.ClinicalDoctorIdentityResolver;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.ClinicalOrderPreparationService;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class ClinicalRoundBillingAdapter implements ClinicalRoundBillingPort {
    private final ServiceOrderRepository orders;
    private final ClinicalOrderingRoundRepository rounds;
    private final CoordinationGuardService guard;
    private final Clock clock;
    private final ClinicalDoctorIdentityResolver doctors;
    private final ClinicalOrderPreparationService preparation;

    @Autowired
    public ClinicalRoundBillingAdapter(ServiceOrderRepository orders, ClinicalOrderingRoundRepository rounds,
            CoordinationGuardService guard, Clock clock,
            ClinicalDoctorIdentityResolver doctors, ClinicalOrderPreparationService preparation) {
        this.orders = orders; this.rounds = rounds; this.guard = guard; this.clock = clock;
        this.doctors = doctors; this.preparation = preparation;
    }

    public ClinicalRoundBillingAdapter(ServiceOrderRepository orders, ClinicalOrderingRoundRepository rounds,
            CoordinationGuardService guard, Clock clock) {
        this(orders, rounds, guard, clock, null, null);
    }
    @Override
    @Transactional
    public ClinicalRoundBillingSource requirePayableRound(UUID roundId) {
        guard.acquire();
        var round = rounds.findById(roundId).orElseThrow(() -> new BillingException("SOURCE_NOT_BILLABLE"));
        var roundOrders = orders.findByOrderingRoundId(roundId);
        var effective = roundOrders.stream()
                .filter(order -> order.getOrderStatus() != ServiceOrderStatus.CANCELLED)
                .sorted(java.util.Comparator.comparing(order -> order.getId().toString()))
                .map(order -> new PayableOrder(order.getId(), order.getServiceId(),
                        order.getServiceNameSnapshot(), order.getPriceSnapshot())).toList();
        if (effective.isEmpty()) throw new BillingException("SOURCE_NOT_BILLABLE");
        return new ClinicalRoundBillingSource(roundId, round.getVisitId(), roundOrders.get(0).getPatientId(), effective);
    }
    @Override
    @Transactional
    public void markRoundPaid(UUID roundId) {
        guard.acquire();
        if (!rounds.existsById(roundId)) {
            throw new BillingException("SOURCE_NOT_BILLABLE");
        }
        var effective = orders.findByOrderingRoundId(roundId).stream()
                .filter(order -> order.getOrderStatus() != ServiceOrderStatus.CANCELLED).toList();
        effective.forEach(order -> order.markPaid(clock.instant()));
        // Complete the owner write before returning, including when settlement joins an outer transaction.
        orders.saveAllAndFlush(effective);
    }

    @Override
    @Transactional(readOnly = true)
    public List<VisitUnpaidOrder> findUnpaidOrders(UUID visitId) {
        if (visitId == null) return List.of();
        Map<UUID, Integer> roundNumbers = rounds.findByVisitIdOrderByRoundNumberAsc(visitId).stream()
                .collect(java.util.stream.Collectors.toMap(
                        fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ClinicalOrderingRoundJpaEntity::getId,
                        fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ClinicalOrderingRoundJpaEntity::getRoundNumber));
        return orders.findByVisitId(visitId).stream()
                .filter(order -> order.getOrderStatus() == ServiceOrderStatus.ORDERED
                        && order.getPaymentStatus() == ServiceOrderPaymentStatus.PENDING_PAYMENT
                        && (order.getServiceType() == ClinicalServiceType.IMAGING
                                || order.getServiceType() == ClinicalServiceType.LABORATORY))
                .sorted(java.util.Comparator
                        .comparingInt((fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity order) ->
                                roundNumbers.getOrDefault(order.getOrderingRoundId(), Integer.MAX_VALUE))
                        .thenComparing(fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity::getOrderCode))
                .map(order -> new VisitUnpaidOrder(order.getId(), order.getOrderingRoundId(),
                        roundNumbers.getOrDefault(order.getOrderingRoundId(), 0), order.getPatientId(),
                        order.getServiceId(), order.getServiceNameSnapshot(), order.getServiceType().name(),
                        order.getPriceSnapshot()))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<UUID> findRoundIdsByVisit(UUID visitId) {
        if (visitId == null) return List.of();
        return rounds.findByVisitIdOrderByRoundNumberAsc(visitId).stream()
                .map(fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ClinicalOrderingRoundJpaEntity::getId)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public java.util.Optional<UUID> findVisitIdByRoundId(UUID roundId) {
        if (roundId == null) return java.util.Optional.empty();
        return rounds.findById(roundId)
                .map(fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ClinicalOrderingRoundJpaEntity::getVisitId);
    }

    @Override
    @Transactional(readOnly = true)
    public void requireDoctorVisitAccess(UUID visitId, AuthenticatedAccount actor) {
        if (visitId == null || actor == null || doctors == null || preparation == null) {
            throw new BillingException("ACCESS_DENIED");
        }
        try {
            UUID doctorProfileId = doctors.requireDoctorProfile(actor);
            preparation.requireCurrentCare(visitId, doctorProfileId);
        } catch (ClinicalOperationException denied) {
            throw new BillingException("ACCESS_DENIED", denied);
        }
    }
}
