package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitExamStatus;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.QueueRoomRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitExamQueueJpaRepository;
import java.time.Clock;
import java.time.Instant;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitDutyTransferService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;

@Service
public class VisitDutyTransferServiceImpl implements VisitDutyTransferService {
    private final ClinicVisitJpaRepository visits;
    private final VisitCareAssignmentRepository assignments;
    private final VisitExamQueueService queue;
    private final VisitRoomJpaRepository rooms;
    private final QueueRoomRepository roomQueue;
    private final VisitExamQueueJpaRepository examRows;
    private final Clock clock;

    @Autowired
    public VisitDutyTransferServiceImpl(ClinicVisitJpaRepository visits, VisitCareAssignmentRepository assignments,
            VisitExamQueueService queue, VisitRoomJpaRepository rooms, QueueRoomRepository roomQueue,
            VisitExamQueueJpaRepository examRows, Clock clock) {
        this.visits = visits;
        this.assignments = assignments;
        this.queue = queue;
        this.rooms = rooms;
        this.roomQueue = roomQueue;
        this.examRows = examRows;
        this.clock = clock;
    }

    public VisitDutyTransferServiceImpl(ClinicVisitJpaRepository visits, VisitCareAssignmentRepository assignments,
            VisitExamQueueService queue) {
        this(visits, assignments, queue, null, null, null, Clock.systemUTC());
    }

    public VisitDutyTransferServiceImpl(ClinicVisitJpaRepository visits, VisitCareAssignmentRepository assignments,
            VisitExamQueueService queue, VisitRoomJpaRepository rooms, QueueRoomRepository roomQueue) {
        this(visits, assignments, queue, rooms, roomQueue, null, Clock.systemUTC());
    }

    @Override
    @Transactional(readOnly = true)
    public List<OngoingCalledVisit> findOngoingCalledVisits(UUID doctorId, Instant from, Instant to) {
        if (doctorId == null || from == null || to == null || !from.isBefore(to))
            throw new IllegalArgumentException("Doctor and positive interval are required");
        // We cannot predict how long an active visit will last into a future duty slot.
        if (from.isAfter(clock.instant()) || !to.isAfter(clock.instant())) return List.of();
        if (examRows == null) throw new IllegalStateException("Exam queue repository is unavailable");
        return examRows.findOngoingDutyVisits(doctorId, to).stream()
                .map(row -> new OngoingCalledVisit(row.getVisitId(), row.getAppointmentId(), row.getStartsAt()))
                .toList();
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean lockAndHasActiveRoomUse(UUID roomId) {
        if (roomId == null) return false;
        if (rooms == null || roomQueue == null) throw new IllegalStateException("Room locking is unavailable");
        rooms.findByIdForUpdate(roomId).orElseThrow(() -> new VisitOperationException("MSG-41"));
        var exam = roomQueue.lockRoom(roomId, "EXAM");
        var review = roomQueue.lockRoom(roomId, "RESULT_REVIEW");
        return java.util.stream.Stream.concat(exam.stream(), review.stream())
                .anyMatch(row -> "CALLED".equals(row.getStatus()) || "IN_EXAMINATION".equals(row.getStatus()));
    }

    @Override
    @Transactional(readOnly = true)
    public VisitDutyTransferState inspect(UUID appointmentId, UUID sourceDoctorId) {
        var linked = visits.findByOriginatingAppointmentId(appointmentId);
        if (linked.isEmpty()) return new VisitDutyTransferState(null, Disposition.NO_VISIT, null);
        if (linked.size() != 1) return blocked(null, "Có nhiều lượt khám liên kết với lịch hẹn");
        var visit = linked.getFirst();
        var row = queue.find(visit.getId()).orElse(null);
        if (row == null) return blocked(visit.getId(), "Không tìm thấy hàng chờ khám");
        if (!sourceDoctorId.equals(row.doctorProfileId())) {
            return blocked(visit.getId(), "Bác sĩ trong hàng chờ không khớp lịch hẹn");
        }
        var active = assignments.findByVisitIdAndStatusIn(visit.getId(), List.of("RESERVED", "IN_PROGRESS"));
        if (queue.hasBeenCalledOrStarted(visit.getId())
                || active.stream().anyMatch(a -> "IN_PROGRESS".equals(a.getStatus()))) {
            return new VisitDutyTransferState(visit.getId(), Disposition.CONTINUE, null);
        }
        if (row.examStatus() == VisitExamStatus.CALLED || row.examStatus() == VisitExamStatus.ABSENT
                || row.examStatus() == VisitExamStatus.IN_EXAMINATION
                || row.examStatus() == VisitExamStatus.AWAITING_CONCLUSION
                || row.examStatus() == VisitExamStatus.COMPLETED) {
            return new VisitDutyTransferState(visit.getId(), Disposition.CONTINUE, null);
        }
        if (!"OPEN".equals(visit.getStatus()) || row.examStatus() != VisitExamStatus.WAITING) {
            return blocked(visit.getId(), "Trạng thái lượt khám không cho phép chuyển");
        }
        if (active.stream().anyMatch(a -> !sourceDoctorId.equals(a.getDoctorProfileId()))) {
            return blocked(visit.getId(), "Phân công lượt khám không khớp bác sĩ cũ");
        }
        return new VisitDutyTransferState(visit.getId(), Disposition.WAITING, null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void transferWaiting(UUID appointmentId, UUID sourceDoctorId, UUID targetDoctorId, UUID targetRoomId) {
        var state = inspect(appointmentId, sourceDoctorId);
        if (state.disposition() != Disposition.WAITING) throw new VisitOperationException("VISIT_EXAM_STATE_CONFLICT");
        queue.transferWaitingForDuty(state.visitId(), sourceDoctorId, targetDoctorId, targetRoomId);
        assignments.findByVisitIdAndStatusIn(state.visitId(), List.of("RESERVED"))
                .forEach(a -> a.reassignReservedDoctor(sourceDoctorId, targetDoctorId));
    }

    private static VisitDutyTransferState blocked(UUID visitId, String reason) {
        return new VisitDutyTransferState(visitId, Disposition.BLOCKED, reason);
    }
}
