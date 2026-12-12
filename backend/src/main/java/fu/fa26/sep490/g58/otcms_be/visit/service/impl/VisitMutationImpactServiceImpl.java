package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitExamStatus;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitLifecycleRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInVisitLifecycleRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Visit-owned read and cancellation use cases for guarded Staff/Appointment mutations. */
@Service
public class VisitMutationImpactServiceImpl implements VisitMutationImpactService {
    private final VisitCareAssignmentRepository assignments;
    private final ClinicVisitJpaRepository visits;
    private final VisitLifecycleRepository lifecycle;
    private final WalkInVisitLifecycleRepository visitWrites;
    private final VisitExamQueueService examQueue;
    private final CoordinationGuardService guard;
    private final VisitAuditRecorder audit;

    public VisitMutationImpactServiceImpl(VisitCareAssignmentRepository assignments) {
        this(assignments, null, null, null, null, null, null);
    }

    @Autowired
    public VisitMutationImpactServiceImpl(VisitCareAssignmentRepository assignments,
            ClinicVisitJpaRepository visits, VisitLifecycleRepository lifecycle,
            WalkInVisitLifecycleRepository visitWrites, VisitExamQueueService examQueue,
            CoordinationGuardService guard, VisitAuditRecorder audit) {
        this.assignments = assignments;
        this.visits = visits;
        this.lifecycle = lifecycle;
        this.visitWrites = visitWrites;
        this.examQueue = examQueue;
        this.guard = guard;
        this.audit = audit;
    }

    @Override
    @Transactional(readOnly = true)
    public long countActiveCareOverlapping(UUID doctorId, Instant fromInclusive, Instant toExclusive) {
        return assignments.countActiveCareOverlapping(doctorId, fromInclusive, toExclusive);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean hasAnyActiveCare(UUID doctorId) {
        return assignments.countActiveCare(doctorId) > 0;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CareInterval> findActiveCareIntervals(UUID doctorId) {
        return assignments.findActiveCareIntervals(doctorId).stream()
                .map(row -> new CareInterval(toInstant(row[0]), toInstant(row[1])))
                .toList();
    }

    /*
     * Commits on its own (REQUIRES_NEW). The deferred DB trigger enforce_appointment_visit_link checks, at commit, that
     * every visit changed in the transaction is still its appointment's linked visit; the caller unlinks the
     * appointment afterwards (CONFIRMED requires visit_id null), so both writes cannot share one transaction.
     * Idempotent: a visit that is no longer OPEN is left as is, so a failed caller can simply retry.
     */
    @Override
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void cancelWaitingVisitForAppointmentCancellation(UUID visitId, Instant now) {
        if (visitId == null || visits == null || examQueue == null || lifecycle == null || visitWrites == null) {
            return;
        }
        if (guard != null) {
            guard.acquire();
        }
        var visit = visits.findByIdForUpdate(visitId).orElse(null);
        if (visit == null || !"OPEN".equals(visit.getStatus())) {
            return;
        }
        var exam = examQueue.find(visitId).orElse(null);
        VisitExamStatus status = exam == null ? null : exam.examStatus();
        if (status == VisitExamStatus.IN_EXAMINATION
                || status == VisitExamStatus.AWAITING_CONCLUSION
                || status == VisitExamStatus.COMPLETED) {
            throw new IllegalStateException("Lượt khám đang được thực hiện hoặc đã kết thúc, không thể hủy.");
        }
        lifecycle.closeServiceEntries(visitId, now);
        if (status != null && status != VisitExamStatus.CANCELLED) {
            examQueue.cancel(visitId, now);
        }
        lifecycle.releaseOpenCare(visitId, now);
        visitWrites.closeOpenVisit(visitId, now);
        if (audit != null) {
            audit.lifecycleEvent("VISIT_LEFT", "VISIT", visitId, visitId, null, now,
                    Map.of("reason", "DOCTOR_UNAVAILABLE"), "admin-unavailability-cancel");
        }
    }

    private static Instant toInstant(Object value) {
        if (value instanceof Instant instant) return instant;
        if (value instanceof OffsetDateTime offsetDateTime) return offsetDateTime.toInstant();
        if (value instanceof Timestamp timestamp) return timestamp.toInstant();
        throw new IllegalStateException("Unexpected JPA timestamp value: " + value.getClass().getName());
    }
}
