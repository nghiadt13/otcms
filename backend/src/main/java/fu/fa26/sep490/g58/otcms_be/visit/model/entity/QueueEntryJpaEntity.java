package fu.fa26.sep490.g58.otcms_be.visit.model.entity;

import fu.fa26.sep490.g58.otcms_be.visit.model.VisitExamStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * One row of {@code queue_entries}: either the walk-in reception queue (stage RECEPTION) or the doctor's exam
 * queue (stage EXAM). Both queues share {@code status} values such as WAITING, so every query on this table must
 * filter by {@code stage} (see the two queue repositories). The stage never changes after insert.
 *
 * <p>Exam mutators only assign fields; legal moves are checked by VisitExamQueueServiceImpl through
 * {@link VisitExamStatus#canMoveTo(VisitExamStatus)}. Reception rows are closed only by
 * {@code WalkInReceptionQueueEntryJpaRepository.leaveReception} (a guarded native UPDATE).
 */
@Entity
@Table(name = "queue_entries")
public class QueueEntryJpaEntity {
    public static final String STAGE_RECEPTION = "RECEPTION";
    public static final String STAGE_EXAM = "EXAM";
    public static final String STAGE_SERVICE = "SERVICE";
    public static final String STAGE_RESULT_REVIEW = "RESULT_REVIEW";
    public static final String RECEPTION_WAITING = "WAITING";

    @Id
    private UUID id;

    @Column(name = "visit_id", updatable = true)
    private UUID visitId;

    @Column(nullable = false, length = 16, updatable = false)
    private String stage;

    @Column(nullable = false, length = 32)
    private String status;

    /** RECEPTION only: equals visits.arrived_at, orders the FIFO queue. */
    @Column(name = "arrived_at", updatable = false)
    private Instant arrivedAt;

    /** RECEPTION: when the row entered the queue. EXAM: when the row was created (old visit_exam_queue.created_at). */
    @Column(name = "entered_at", nullable = false, updatable = false)
    private Instant enteredAt;

    @Column(name = "left_at")
    private Instant leftAt;

    @Column(name = "exit_reason", length = 24)
    private String exitReason;

    @Column(name = "doctor_profile_id")
    private UUID doctorProfileId;

    @Column(name = "room_id")
    private UUID roomId;

    @Column(name = "service_id")
    private UUID serviceId;

    @Column(name = "clinic_date")
    private LocalDate clinicDate;

    @Column(name = "queue_number")
    private Integer queueNumber;

    @Column(name = "sort_order", nullable = false)
    private long sortOrder;

    @Column(name = "called_at")
    private Instant calledAt;

    @Column(name = "absent_at")
    private Instant absentAt;

    @Column(name = "service_order_id")
    private UUID serviceOrderId;

    @Column(name = "queued_at")
    private Instant queuedAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "awaiting_at")
    private Instant awaitingAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    @Column(name = "appointment_id", updatable = false)
    private UUID appointmentId;

    @Column(name = "service_order_round_id", updatable = false)
    private UUID serviceOrderRoundId;

    @Column(name = "counter_display_name", length = 120)
    private String counterDisplayName;

    @Column(name = "counter_phone", length = 20)
    private String counterPhone;

    @Column(name = "counter_service_type", length = 32)
    private String counterServiceType;

    @Column(name = "ticket_token", length = 64, updatable = false)
    private String ticketToken;

    protected QueueEntryJpaEntity() { }

    /** Walk-in reception queue: a new row always starts WAITING. */
    public static QueueEntryJpaEntity reception(UUID visitId, Instant arrivedAt, Instant enteredAt) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.visitId = visitId;
        entity.stage = STAGE_RECEPTION;
        entity.status = RECEPTION_WAITING;
        entity.arrivedAt = arrivedAt;
        entity.enteredAt = enteredAt;
        entity.sortOrder = arrivedAt.toEpochMilli();
        return entity;
    }

    /** Unified reception counter queue: public or manual walk-in ticket (no visit yet). */
    public static QueueEntryJpaEntity receptionWalkInTicket(LocalDate clinicDate, int queueNumber,
            String displayName, String phone, String serviceType, String ticketToken, Instant arrivedAt) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.stage = STAGE_RECEPTION;
        entity.status = RECEPTION_WAITING;
        entity.clinicDate = clinicDate;
        entity.queueNumber = queueNumber;
        entity.counterDisplayName = displayName;
        entity.counterPhone = phone;
        entity.counterServiceType = serviceType;
        entity.ticketToken = ticketToken;
        entity.arrivedAt = arrivedAt;
        entity.enteredAt = arrivedAt;
        entity.sortOrder = arrivedAt.toEpochMilli();
        return entity;
    }

    /** Unified reception counter queue: unpaid booked appointment arriving at reception. */
    public static QueueEntryJpaEntity receptionAppointmentTicket(UUID appointmentId, LocalDate clinicDate,
            int queueNumber, String displayName, Instant arrivedAt) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.appointmentId = appointmentId;
        entity.stage = STAGE_RECEPTION;
        entity.status = RECEPTION_WAITING;
        entity.clinicDate = clinicDate;
        entity.queueNumber = queueNumber;
        entity.counterDisplayName = displayName;
        entity.arrivedAt = arrivedAt;
        entity.enteredAt = arrivedAt;
        entity.sortOrder = arrivedAt.toEpochMilli();
        return entity;
    }

    /** Unified reception counter queue: cash payment for clinical ordering round. */
    public static QueueEntryJpaEntity receptionCashOrderTicket(UUID visitId, UUID serviceOrderRoundId,
            LocalDate clinicDate, int queueNumber, Instant queuedAt) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.visitId = visitId;
        entity.serviceOrderRoundId = serviceOrderRoundId;
        entity.stage = STAGE_RECEPTION;
        entity.status = RECEPTION_WAITING;
        entity.clinicDate = clinicDate;
        entity.queueNumber = queueNumber;
        entity.arrivedAt = queuedAt;
        entity.enteredAt = queuedAt;
        entity.sortOrder = queuedAt.toEpochMilli();
        return entity;
    }

    public void attachVisit(UUID newVisitId) {
        requireStage(STAGE_RECEPTION);
        if (this.visitId == null && newVisitId != null) {
            this.visitId = newVisitId;
        }
    }

    public void recallToReception() {
        requireStage(STAGE_RECEPTION);
        this.status = RECEPTION_WAITING;
    }

    public void closeReception(Instant at, String reason) {
        requireStage(STAGE_RECEPTION);
        this.status = "LEFT_RECEPTION";
        this.leftAt = at;
        this.exitReason = reason;
    }

    /** Exam queue: walk-in visit created before payment; no queue number yet. */
    public static QueueEntryJpaEntity pendingPayment(UUID visitId, UUID doctorProfileId, UUID serviceId,
            LocalDate clinicDate, Instant createdAt) {
        QueueEntryJpaEntity entity = exam(visitId, doctorProfileId, serviceId, clinicDate, createdAt);
        entity.status = VisitExamStatus.PENDING_PAYMENT.name();
        return entity;
    }

    /** Exam queue: visit queued with its number at once (scheduled check-in or free walk-in). */
    public static QueueEntryJpaEntity waiting(UUID visitId, UUID doctorProfileId, UUID roomId, UUID serviceId,
            LocalDate clinicDate, int queueNumber, Instant at) {
        QueueEntryJpaEntity entity = exam(visitId, doctorProfileId, serviceId, clinicDate, at);
        entity.roomId = roomId;
        entity.queueNumber = queueNumber;
        entity.status = VisitExamStatus.WAITING.name();
        entity.queuedAt = at;
        return entity;
    }

    private static QueueEntryJpaEntity exam(UUID visitId, UUID doctorProfileId, UUID serviceId,
            LocalDate clinicDate, Instant createdAt) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.visitId = visitId;
        entity.stage = STAGE_EXAM;
        entity.doctorProfileId = doctorProfileId;
        entity.serviceId = serviceId;
        entity.clinicDate = clinicDate;
        entity.enteredAt = createdAt;
        entity.sortOrder = createdAt.toEpochMilli();
        return entity;
    }

    /** PENDING_PAYMENT to WAITING: the number belongs to the day the visit is admitted. */
    public void admit(int number, UUID admittedRoomId, LocalDate admittedOn, Instant at) {
        requireExam();
        this.queueNumber = number;
        this.roomId = admittedRoomId;
        this.clinicDate = admittedOn;
        this.status = VisitExamStatus.WAITING.name();
        this.queuedAt = at;
    }

    public void startExamination(Instant at) {
        requireExam();
        this.status = VisitExamStatus.IN_EXAMINATION.name();
        this.startedAt = at;
    }

    public void call(Instant at) {
        status = VisitExamStatus.CALLED.name();
        calledAt = at;
    }

    public void markAbsent(Instant at) {
        status = VisitExamStatus.ABSENT.name();
        absentAt = at;
    }

    public void returnToQueue(long order) {
        status = VisitExamStatus.WAITING.name();
        sortOrder = order;
    }

    public void changeSortOrder(long order) { sortOrder = order; }

    /**
     * AWAITING_CONCLUSION to WAITING: the patient came back within the 7-day period (UC-29 AF2). The row gets today's
     * date, a new number and a fresh order, exactly like a new check-in.
     */
    public void rejoinQueue(int number, UUID rejoinRoomId, LocalDate on, Instant at) {
        requireExam();
        this.queueNumber = number;
        this.roomId = rejoinRoomId;
        this.clinicDate = on;
        this.status = VisitExamStatus.WAITING.name();
        this.queuedAt = at;
        this.sortOrder = at.toEpochMilli();
        this.calledAt = null;
        this.absentAt = null;
    }

    /** Responsibility moves to another doctor (UC-31 AF2). Status and sort_order stay, so the check-in order is kept. */
    public void reassign(UUID newDoctorProfileId, UUID newRoomId, int number) {
        requireExam();
        this.doctorProfileId = newDoctorProfileId;
        this.roomId = newRoomId;
        this.queueNumber = number;
    }

    public void awaitConclusion(Instant at) {
        requireExam();
        this.status = VisitExamStatus.AWAITING_CONCLUSION.name();
        this.awaitingAt = at;
    }

    public void finish(Instant at) {
        requireExam();
        this.status = VisitExamStatus.COMPLETED.name();
        this.finishedAt = at;
    }

    public void cancel(Instant at) {
        requireExam();
        this.status = VisitExamStatus.CANCELLED.name();
        this.finishedAt = at;
    }

    /**
     * Service room queue (stage SERVICE, phase 08): one row per paid service order, WAITING with its room number.
     * {@code sortOrder} is the FIFO position; a patient moving to the next room gets a fresh one.
     */
    public static QueueEntryJpaEntity service(UUID visitId, UUID serviceOrderId, UUID roomId, UUID serviceId,
            LocalDate clinicDate, int queueNumber, long sortOrder, Instant at) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.visitId = visitId;
        entity.stage = STAGE_SERVICE;
        entity.status = "WAITING";
        entity.serviceOrderId = serviceOrderId;
        entity.roomId = roomId;
        entity.serviceId = serviceId;
        entity.clinicDate = clinicDate;
        entity.queueNumber = queueNumber;
        entity.enteredAt = at;
        entity.queuedAt = at;
        entity.sortOrder = sortOrder;
        return entity;
    }

    /** Result-review queue (stage RESULT_REVIEW, NF-04): the patient waits in the attending doctor's room to hear results. */
    public static QueueEntryJpaEntity resultReview(UUID visitId, UUID doctorProfileId, UUID roomId,
            LocalDate clinicDate, int queueNumber, Instant at) {
        QueueEntryJpaEntity entity = new QueueEntryJpaEntity();
        entity.id = UUID.randomUUID();
        entity.visitId = visitId;
        entity.stage = STAGE_RESULT_REVIEW;
        entity.status = "WAITING";
        entity.doctorProfileId = doctorProfileId;
        entity.roomId = roomId;
        entity.clinicDate = clinicDate;
        entity.queueNumber = queueNumber;
        entity.enteredAt = at;
        entity.queuedAt = at;
        entity.sortOrder = at.toEpochMilli();
        return entity;
    }

    /** SERVICE: the technician started the service (CALLED to IN_EXAMINATION). */
    public void startService(Instant at) {
        requireStage(STAGE_SERVICE);
        status = "IN_EXAMINATION";
        startedAt = at;
    }

    /** SERVICE or RESULT_REVIEW: the stay in this room is over. */
    public void closeStay(Instant at) {
        status = "COMPLETED";
        finishedAt = at;
    }

    /** SERVICE or RESULT_REVIEW: the entry leaves the queue without being served (cannot perform, visit ended). */
    public void cancelStay(Instant at) {
        status = "CANCELLED";
        finishedAt = at;
    }

    public void rejoinRoomQueue(UUID room, LocalDate day, int number, Instant at) {
        if (!STAGE_SERVICE.equals(stage) && !STAGE_RESULT_REVIEW.equals(stage)) {
            throw new IllegalStateException("not a room queue row: " + id);
        }
        roomId = room;
        clinicDate = day;
        queueNumber = number;
        status = "WAITING";
        queuedAt = at;
        sortOrder = at.toEpochMilli();
        calledAt = null;
        absentAt = null;
        startedAt = null;
        finishedAt = null;
    }

    private void requireStage(String expected) {
        if (!expected.equals(stage)) throw new IllegalStateException("not a " + expected + " queue row: " + id);
    }

    private void requireExam() {
        if (!STAGE_EXAM.equals(stage)) throw new IllegalStateException("not an exam queue row: " + id);
    }

    public UUID getId() { return id; }
    public UUID getVisitId() { return visitId; }
    public String getStage() { return stage; }
    public String getStatus() { return status; }
    public Instant getArrivedAt() { return arrivedAt; }
    public Instant getEnteredAt() { return enteredAt; }
    public Instant getLeftAt() { return leftAt; }
    public String getExitReason() { return exitReason; }
    public UUID getDoctorProfileId() { return doctorProfileId; }
    public UUID getRoomId() { return roomId; }
    public UUID getServiceId() { return serviceId; }
    public LocalDate getClinicDate() { return clinicDate; }
    public Integer getQueueNumber() { return queueNumber; }
    public long getSortOrder() { return sortOrder; }
    public Instant getCalledAt() { return calledAt; }
    public Instant getAbsentAt() { return absentAt; }
    public UUID getServiceOrderId() { return serviceOrderId; }
    public Instant getQueuedAt() { return queuedAt; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getAwaitingAt() { return awaitingAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public UUID getAppointmentId() { return appointmentId; }
    public UUID getServiceOrderRoundId() { return serviceOrderRoundId; }
    public String getCounterDisplayName() { return counterDisplayName; }
    public String getCounterPhone() { return counterPhone; }
    public String getCounterServiceType() { return counterServiceType; }
    public String getTicketToken() { return ticketToken; }

    /** Exam rows only: the status as the exam enum. */
    public VisitExamStatus getExamStatus() {
        requireExam();
        return VisitExamStatus.valueOf(status);
    }

    /** Exam rows only: creation time (name kept from the old visit_exam_queue entity). */
    public Instant getCreatedAt() {
        requireExam();
        return enteredAt;
    }
}
