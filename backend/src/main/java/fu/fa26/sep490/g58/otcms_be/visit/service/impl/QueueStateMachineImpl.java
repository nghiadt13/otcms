package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.service.DoctorAccountAccessService;
import fu.fa26.sep490.g58.otcms_be.auth.service.ReceptionistAccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorScheduleService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.response.QueueRoomDtos;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.QueueRoomRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.QueueStateMachine;
import fu.fa26.sep490.g58.otcms_be.visit.service.ImagingRoomQueueService;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class QueueStateMachineImpl implements QueueStateMachine {
    private final QueueRoomRepository queue;
    private final VisitRoomJpaRepository rooms;
    private final ReceptionistAccountAccessService receptionists;
    private final DoctorAccountAccessService doctors;
    private final DoctorScheduleService schedules;
    private final AppointmentBookingProperties booking;
    private final AuditLogWriter audit;
    private final Clock clock;
    /**
     * Room technicians run the SERVICE queue of their room (UC-46); null in unit
     * tests that only use staff roles.
     */
    private final ImagingRoomQueueService imagingRooms;
    private final StaffRoomAssignmentQueryService staffRooms;

    public QueueStateMachineImpl(QueueRoomRepository queue, VisitRoomJpaRepository rooms,
            ReceptionistAccountAccessService receptionists, DoctorAccountAccessService doctors,
            DoctorScheduleService schedules, AppointmentBookingProperties booking, AuditLogWriter audit, Clock clock) {
        this(queue, rooms, receptionists, doctors, schedules, booking, audit, clock, null, null);
    }

    public QueueStateMachineImpl(QueueRoomRepository queue, VisitRoomJpaRepository rooms,
            ReceptionistAccountAccessService receptionists, DoctorAccountAccessService doctors,
            DoctorScheduleService schedules, AppointmentBookingProperties booking, AuditLogWriter audit, Clock clock,
            ImagingRoomQueueService imagingRooms) {
        this(queue, rooms, receptionists, doctors, schedules, booking, audit, clock, imagingRooms, null);
    }

    @Autowired
    public QueueStateMachineImpl(QueueRoomRepository queue, VisitRoomJpaRepository rooms,
            ReceptionistAccountAccessService receptionists, DoctorAccountAccessService doctors,
            DoctorScheduleService schedules, AppointmentBookingProperties booking, AuditLogWriter audit, Clock clock,
            ImagingRoomQueueService imagingRooms, StaffRoomAssignmentQueryService staffRooms) {
        this.queue = queue;
        this.rooms = rooms;
        this.receptionists = receptionists;
        this.doctors = doctors;
        this.schedules = schedules;
        this.booking = booking;
        this.audit = audit;
        this.clock = clock;
        this.imagingRooms = imagingRooms;
        this.staffRooms = staffRooms;
    }

    @Override
    @Transactional
    public QueueRoomDtos.Entry callNext(UUID roomId, String stage, AuthenticatedAccount actor) {
        // UC32 step 3: a blank stage lets the system choose the queue (result review
        // first, then exam).
        boolean auto = stage == null || stage.isBlank();
        if (!auto)
            validateStage(stage);
        authorize(actor, roomId, false, auto ? null : stage);
        if (!auto && QueueEntryJpaEntity.STAGE_SERVICE.equals(stage)) {
            List<QueueEntryJpaEntity> rows = lock(roomId, stage);
            if (rows.stream().anyMatch(this::busy))
                throw error("MSG-42");
            QueueEntryJpaEntity next = rows.stream().filter(this::today).filter(q -> "WAITING".equals(q.getStatus()))
                    .findFirst().orElseThrow(() -> error("MSG-41"));
            next.call(clock.instant());
            return dto(next);
        }
        // R4-16 (BR-28, UC32): a doctor's room serves one patient at a time, across its
        // exam and result-review queues.
        List<QueueEntryJpaEntity> rows = lockDoctorRoom(roomId);
        if (rows.stream().anyMatch(this::busy))
            throw error("MSG-42");
        List<QueueEntryJpaEntity> todayRows = rows.stream().filter(this::today).toList();
        QueueEntryJpaEntity next = auto
                ? UnifiedDoctorQueueOrdering.nextWaiting(todayRows)
                : nextWaiting(todayRows, stage);
        if (next == null)
            throw error("MSG-41");
        next.call(clock.instant());
        return dto(next);
    }

    @Override
    @Transactional
    public QueueRoomDtos.Entry markAbsent(UUID entryId, AuthenticatedAccount actor) {
        QueueRoomRepository.Location location = requireLocation(entryId);
        if (QueueEntryJpaEntity.STAGE_SERVICE.equals(location.getStage()) && actor != null
                && actor.accountRole() == AccountRole.RECEPTIONIST)
            throw error("MSG-40");
        authorize(actor, location.getRoomId(), false, location.getStage());
        QueueEntryJpaEntity entry = lockedEntry(entryId, location);
        if (!today(entry) || !"CALLED".equals(entry.getStatus()))
            throw error("MSG-42");
        entry.markAbsent(clock.instant());
        audit.record(AuditEntry.builder("queue_entries", "VISIT", "QUEUE_ABSENT", "QUEUE_ENTRY")
                .entityId(entryId).actorAccountId(actor.accountId())
                .beforeState(Map.of("status", "CALLED")).afterState(Map.of("status", "ABSENT")).build());
        return dto(entry);
    }

    @Override
    @Transactional
    public QueueRoomDtos.Entry returnFromAbsence(UUID entryId, UUID beforeEntryId, String reason,
            AuthenticatedAccount actor) {
        if (reason == null || reason.isBlank())
            throw error("MSG-39");
        QueueRoomRepository.Location location = requireLocation(entryId);
        authorize(actor, location.getRoomId(), true, location.getStage());
        List<QueueEntryJpaEntity> locked = lock(location.getRoomId(), location.getStage());
        QueueEntryJpaEntity entry = locked.stream().filter(q -> q.getId().equals(entryId)).findFirst()
                .orElseThrow(() -> error("MSG-41"));
        if (!"ABSENT".equals(entry.getStatus()) || entry.getAbsentAt() == null
                || !entry.getAbsentAt().atZone(booking.clinicTimeZone()).toLocalDate()
                        .equals(clock.instant().atZone(booking.clinicTimeZone()).toLocalDate()))
            throw error("MSG-42");
        List<QueueEntryJpaEntity> active = new ArrayList<>(locked.stream().filter(this::today)
                .filter(q -> List.of("WAITING", "CALLED", "IN_EXAMINATION").contains(q.getStatus())).toList());
        int position = active.size();
        if (QueueEntryJpaEntity.STAGE_SERVICE.equals(location.getStage())) {
            position = 0;
            while (position < active.size() && !"WAITING".equals(active.get(position).getStatus()))
                position++;
        } else if (beforeEntryId != null) {
            position = -1;
            for (int i = 0; i < active.size(); i++)
                if (active.get(i).getId().equals(beforeEntryId))
                    position = i;
            if (position < 0)
                throw error("MSG-41");
        }
        for (int i = position; i < active.size(); i++) {
            if (!"WAITING".equals(active.get(i).getStatus()))
                throw error("MSG-42");
        }
        long oldOrder = entry.getSortOrder();
        // End of queue: order like a fresh check-in (epoch ms, same rule as the V128
        // insert trigger),
        // so later check-ins stay behind the returned patient.
        Long order = position == active.size()
                ? Long.valueOf(Math.max(active.isEmpty() ? Long.MIN_VALUE : active.getLast().getSortOrder() + 1,
                        clock.millis()))
                : insertionOrder(active, position);
        if (order == null) {
            for (int i = 0; i < active.size(); i++)
                active.get(i).changeSortOrder((i + 1L) * 1_000_000L);
            order = insertionOrder(active, position);
        }
        entry.returnToQueue(order);
        audit.record(AuditEntry.builder("queue_entries", "VISIT", "QUEUE_REPOSITION", "QUEUE_ENTRY")
                .entityId(entryId).actorAccountId(actor.accountId()).correctionReason(reason.trim())
                .beforeState(Map.of("sortOrder", oldOrder, "status", "ABSENT"))
                .afterState(Map.of("sortOrder", order, "status", "WAITING")).build());
        return dto(entry);
    }

    @Override
    @Transactional(readOnly = true)
    public List<QueueRoomDtos.Entry> list(UUID roomId, String stage, AuthenticatedAccount actor) {
        boolean unified = stage == null || stage.isBlank() || "UNIFIED".equals(stage);
        if (!unified)
            validateStage(stage);
        authorize(actor, roomId, false, unified ? null : stage);
        if (!rooms.existsById(roomId))
            throw error("MSG-41");
        if (unified) {
            List<QueueEntryJpaEntity> combined = new ArrayList<>();
            combined.addAll(queue.findRoom(roomId, QueueEntryJpaEntity.STAGE_EXAM));
            combined.addAll(queue.findRoom(roomId, QueueEntryJpaEntity.STAGE_RESULT_REVIEW));
            List<QueueEntryJpaEntity> todayEntries = combined.stream().filter(this::today).toList();
            return UnifiedDoctorQueueOrdering.orderForDisplay(todayEntries).stream()
                    .map(QueueStateMachineImpl::dto).toList();
        }
        return queue.findRoom(roomId, stage).stream().filter(this::today).map(QueueStateMachineImpl::dto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<Integer> nowServing(UUID roomId) {
        if (!rooms.existsById(roomId))
            throw error("MSG-41");
        // R4-17: a patient called from the result-review queue shows on the call screen
        // too.
        return List.of("EXAM", "SERVICE", "RESULT_REVIEW").stream()
                .flatMap(stage -> queue.findRoom(roomId, stage).stream())
                .filter(this::today).filter(q -> "CALLED".equals(q.getStatus()))
                .map(QueueEntryJpaEntity::getQueueNumber).filter(java.util.Objects::nonNull).toList();
    }

    private List<QueueEntryJpaEntity> lock(UUID roomId, String stage) {
        validateStage(stage);
        rooms.findByIdForUpdate(roomId).orElseThrow(() -> error("MSG-41"));
        return queue.lockRoom(roomId, stage);
    }

    /**
     * Locks the room once, then the exam and result-review rows of a doctor's room
     * together (R4-16).
     */
    private List<QueueEntryJpaEntity> lockDoctorRoom(UUID roomId) {
        rooms.findByIdForUpdate(roomId).orElseThrow(() -> error("MSG-41"));
        List<QueueEntryJpaEntity> rows = new ArrayList<>(queue.lockRoom(roomId, QueueEntryJpaEntity.STAGE_EXAM));
        rows.addAll(queue.lockRoom(roomId, QueueEntryJpaEntity.STAGE_RESULT_REVIEW));
        return rows;
    }

    private QueueEntryJpaEntity lockedEntry(UUID id, QueueRoomRepository.Location location) {
        return lock(location.getRoomId(), location.getStage()).stream()
                .filter(q -> q.getId().equals(id)).findFirst().orElseThrow(() -> error("MSG-41"));
    }

    private QueueRoomRepository.Location requireLocation(UUID id) {
        return queue.findLocation(id).filter(q -> q.getRoomId() != null).orElseThrow(() -> error("MSG-41"));
    }

    private void authorize(AuthenticatedAccount actor, UUID roomId, boolean receptionistOnly, String stage) {
        if (actor == null || actor.accountId() == null || roomId == null)
            throw error("MSG-40");
        // UC-46: the technician assigned to the room works its SERVICE queue (call,
        // absent, return).
        if (!receptionistOnly && QueueEntryJpaEntity.STAGE_SERVICE.equals(stage)
                && actor.accountRole() == AccountRole.IMAGING_TECHNICIAN
                && imagingRooms != null && imagingRooms.isAssignedTechnician(actor.accountId(), roomId))
            return;
        if (!receptionistOnly && QueueEntryJpaEntity.STAGE_SERVICE.equals(stage)
                && actor.accountRole() == AccountRole.LAB_TECHNICIAN
                && staffRooms != null && staffRooms.isLabTechnicianAssigned(actor.accountId(), roomId, clock.instant()))
            return;
        if (actor.accountRole() == AccountRole.RECEPTIONIST
                && receptionists.isActiveReceptionistAccount(actor.accountId()))
            return;
        Instant now = clock.instant();
        if (!receptionistOnly && actor.accountRole() == AccountRole.DOCTOR
                && doctors.isActiveDoctorAccount(actor.accountId())
                && schedules.forAccount(actor.accountId(), now, now.plusSeconds(1)).stream()
                        .anyMatch(shift -> roomId.equals(shift.roomId())))
            return;
        throw error("MSG-40");
    }

    /**
     * Exam rows use their clinic date (a returning patient is moved to today);
     * other rows use the entry day.
     */
    private boolean today(QueueEntryJpaEntity q) {
        java.time.LocalDate day = q.getClinicDate() != null ? q.getClinicDate()
                : q.getEnteredAt().atZone(booking.clinicTimeZone()).toLocalDate();
        return day.equals(clock.instant().atZone(booking.clinicTimeZone()).toLocalDate());
    }

    /**
     * A patient is being served in this room now: today's row is CALLED or
     * IN_EXAMINATION.
     */
    private boolean busy(QueueEntryJpaEntity q) {
        return today(q) && ("CALLED".equals(q.getStatus()) || "IN_EXAMINATION".equals(q.getStatus()));
    }

    /**
     * First patient of today waiting in the given stage (rows arrive in queue
     * order).
     */
    private QueueEntryJpaEntity nextWaiting(List<QueueEntryJpaEntity> rows, String stage) {
        return rows.stream().filter(q -> stage.equals(q.getStage())).filter(this::today)
                .filter(q -> "WAITING".equals(q.getStatus())).findFirst().orElse(null);
    }

    private static Long insertionOrder(List<QueueEntryJpaEntity> rows, int position) {
        if (rows.isEmpty())
            return 1_000_000L;
        if (position == 0)
            return rows.getFirst().getSortOrder() > Long.MIN_VALUE + 1_000_000L
                    ? rows.getFirst().getSortOrder() - 1_000_000L
                    : null;
        if (position == rows.size())
            return rows.getLast().getSortOrder() < Long.MAX_VALUE - 1_000_000L
                    ? rows.getLast().getSortOrder() + 1_000_000L
                    : null;
        long left = rows.get(position - 1).getSortOrder(), right = rows.get(position).getSortOrder();
        if (left >= right || left + 1 == right)
            return null;
        return (left & right) + ((left ^ right) >> 1);
    }

    private static void validateStage(String stage) {
        if (!"EXAM".equals(stage) && !"SERVICE".equals(stage) && !"RESULT_REVIEW".equals(stage))
            throw error("MSG-39");
    }

    private static QueueRoomDtos.Entry dto(QueueEntryJpaEntity q) {
        return new QueueRoomDtos.Entry(q.getId(), q.getVisitId(), q.getQueueNumber(), q.getStage(), q.getStatus(),
                q.getSortOrder());
    }

    private static VisitOperationException error(String code) {
        return new VisitOperationException(code);
    }
}
