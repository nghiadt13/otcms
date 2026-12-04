package fu.fa26.sep490.g58.otcms_be.visit.service;

import fu.fa26.sep490.g58.otcms_be.visit.model.ExamQueueEntry;
import fu.fa26.sep490.g58.otcms_be.visit.model.ExamQueueTicket;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/**
 * The only writer of the exam queue ({@code queue_entries (stage EXAM)}).
 * Write methods require an existing transaction and a held {@code CoordinationGuardService} guard
 * from the caller; queue numbers are assigned as max+1 under that guard.
 * An illegal move throws {@code VisitOperationException("VISIT_EXAM_STATE_CONFLICT")}.
 */
public interface VisitExamQueueService {
    /** Check-in of a scheduled visit or a free walk-in: queues the visit as WAITING with a new number. */
    ExamQueueTicket enqueueWaiting(UUID visitId, UUID doctorProfileId, UUID serviceIdOrNull, Instant now);

    /** Walk-in with a fee: creates the row as PENDING_PAYMENT without a number. */
    void createPendingPayment(UUID visitId, UUID doctorProfileId, UUID serviceId, Instant now);

    /** PENDING_PAYMENT to WAITING with a new number. Idempotent when the row is already WAITING. */
    ExamQueueTicket admitAfterPayment(UUID visitId, Instant now);

    /** WAITING to IN_EXAMINATION by the responsible doctor, who may have only one such visit at a time. */
    void startExamination(UUID visitId, UUID doctorProfileId, Instant now);

    /** IN_EXAMINATION to AWAITING_CONCLUSION. Skipped when there is no row or it is already AWAITING_CONCLUSION. */
    void markAwaitingConclusion(UUID visitId, Instant now);

    /** IN_EXAMINATION or AWAITING_CONCLUSION to COMPLETED by the responsible doctor. */
    void complete(UUID visitId, UUID doctorProfileId, Instant now);

    /** PENDING_PAYMENT or WAITING to CANCELLED. Skipped when there is no row. */
    void cancel(UUID visitId, Instant now);

    /**
     * AWAITING_CONCLUSION to WAITING for a patient who returns within the 7-day period (UC-29 AF2): same visit, new
     * number of today in the room of the attending doctor, ordered by the time of this check-in.
     */
    ExamQueueTicket requeueReturning(UUID visitId, Instant now);

    /**
     * Moves the exam entry to another doctor on duty (UC-31 AF2): new queue number and room of that doctor, status and
     * check-in order kept. Allowed from WAITING, ABSENT or AWAITING_CONCLUSION (MSG-42 otherwise); a doctor with no
     * shift now is MSG-41.
     */
    ExamQueueTicket reassignDoctor(UUID visitId, UUID newDoctorProfileId, Instant now);

    /** Transfer an uncalled waiting row to the room chosen by the duty-transfer coordinator. */
    void transferWaitingForDuty(UUID visitId, UUID sourceDoctorId, UUID targetDoctorId, UUID targetRoomId);

    Optional<ExamQueueEntry> find(UUID visitId);

    /** Whether this exam entry has already been called or started, including a later return to waiting. */
    boolean hasBeenCalledOrStarted(UUID visitId);

    /** Service id of the walk-in fee while the row is PENDING_PAYMENT; empty otherwise. */
    Optional<UUID> requiredFeeServiceId(UUID visitId);
}
