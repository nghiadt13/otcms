package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.service.ReceptionistAccountAccessService;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotServiceContext;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.idempotency.model.IdempotencyScope;
import fu.fa26.sep490.g58.otcms_be.idempotency.service.IdempotencyService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.exception.ClinicServiceException;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.GetClinicServiceCatalogService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ClinicServiceBookingQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.CreatedWalkInVisit;
import fu.fa26.sep490.g58.otcms_be.visit.model.ExamQueueEntry;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitCareAssignmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInReceptionQueueEntryJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CreateWalkInVisitServiceImpl implements CreateWalkInVisitService {
    private static final String PATIENT_FK = "clinic_visits_patient_profile_id_fkey";
    private static final String PRIOR_APPOINTMENT_FK = "fk_clinic_visits_prior_appointment_patient";

    private final CoordinationGuardService coordinationGuard;
    private final ClinicVisitJpaRepository visits;
    private final IdempotencyService idempotency;
    private final WalkInReceptionQueueEntryJpaRepository queueEntries;
    private final VisitAuditRecorder audit;
    private final ReceptionistAccountAccessService receptionists;
    private final VisitExamQueueService examQueue;
    private final DoctorProfileIdentityQueryService doctorProfiles;
    private final VisitCareAssignmentRepository careAssignments;
    private final ClinicServiceBookingQueryService bookingServices;
    private final GenerateAvailableSlotsService slotEngine;
    private final AppointmentBookingProperties bookingProperties;
    private final GetClinicServiceCatalogService catalog;
    private final VisitRoomJpaRepository rooms;
    private final Clock clock;

    public CreateWalkInVisitServiceImpl(CoordinationGuardService coordinationGuard, ClinicVisitJpaRepository visits,
            IdempotencyService idempotency, WalkInReceptionQueueEntryJpaRepository queueEntries, VisitAuditRecorder audit,
            ReceptionistAccountAccessService receptionists, VisitExamQueueService examQueue,
            DoctorProfileIdentityQueryService doctorProfiles,
            VisitCareAssignmentRepository careAssignments, ClinicServiceBookingQueryService bookingServices,
            GenerateAvailableSlotsService slotEngine, AppointmentBookingProperties bookingProperties,
            GetClinicServiceCatalogService catalog, VisitRoomJpaRepository rooms, Clock clock) {
        this.coordinationGuard = coordinationGuard;
        this.visits = visits;
        this.idempotency = idempotency;
        this.queueEntries = queueEntries;
        this.audit = audit;
        this.receptionists = receptionists;
        this.examQueue = examQueue;
        this.doctorProfiles = doctorProfiles;
        this.careAssignments = careAssignments;
        this.bookingServices = bookingServices;
        this.slotEngine = slotEngine;
        this.bookingProperties = bookingProperties;
        this.catalog = catalog;
        this.rooms = rooms;
        this.clock = clock;
    }

    @Override
    @Transactional
    public CreatedWalkInVisit create(CreateWalkInVisitCommand command) {
        validate(command);
        if (command.actorRole() != AccountRole.RECEPTIONIST) {
            throw new VisitOperationException("ACCESS_DENIED");
        }

        String key = command.idempotencyKey().trim();
        String fingerprint = fingerprint(command);

        coordinationGuard.acquire();

        // Replay: the key lives in idempotency_records (scope WALK_IN_VISIT, owner = creator). The guard above serializes creates.
        var replay = idempotency.find(IdempotencyScope.WALK_IN_VISIT, command.actorAccountId(), key);
        if (replay.isPresent()) {
            if (!replay.get().matches(fingerprint)) {
                throw new VisitOperationException("IDEMPOTENCY_CONFLICT");
            }
            return result(visits.findById(replay.get().resourceId()).orElseThrow(
                    () -> new IllegalStateException("Walk-in replay visit missing: " + replay.get().resourceId())));
        }

        // The old queue trigger refused a reception entry unless the actor was an ACTIVE RECEPTIONIST account.
        if (!receptionists.isActiveReceptionistAccount(command.actorAccountId())) {
            throw new VisitOperationException("ACCESS_DENIED");
        }

        if (visits.existsByPatientProfileIdAndStatus(command.patientProfileId(), "OPEN")) {
            throw new VisitOperationException("PATIENT_HAS_OPEN_VISIT");
        }

        Instant arrivedAt = clock.instant();
        SlotReservation reservation = requireAvailableSlot(command, arrivedAt);
        BigDecimal fee = requireExaminationFee(command.serviceId());

        UUID visitId = UUID.randomUUID();
        ClinicVisitJpaEntity visit;
        try {
            visit = visits.saveAndFlush(ClinicVisitJpaEntity.walkIn(visitId, command.patientProfileId(),
                    command.priorAppointmentId(), command.actorAccountId(), arrivedAt));
        } catch (DataIntegrityViolationException exception) {
            if (hasConstraint(exception, PATIENT_FK) || hasConstraint(exception, PRIOR_APPOINTMENT_FK)) {
                throw new VisitOperationException("RESOURCE_NOT_FOUND", exception);
            }
            throw exception;
        }
        // Same transaction as the visit insert. False means another request took the key first; the guard prevents that.
        if (!idempotency.record(IdempotencyScope.WALK_IN_VISIT, command.actorAccountId(), key, fingerprint, visitId)) {
            throw new VisitOperationException("IDEMPOTENCY_CONFLICT");
        }

        audit.walkInCreated(command.actorAccountId(), visitId, arrivedAt, command.correlationId());
        QueueEntryJpaEntity entry = queueEntries.saveAndFlush(QueueEntryJpaEntity.reception(visitId, arrivedAt, arrivedAt));
        audit.queueEntered(visitId, entry.getId(), command.actorAccountId(), command.correlationId());
        UUID assignmentId = UUID.randomUUID();
        careAssignments.saveAndFlush(VisitCareAssignmentJpaEntity.reservedWalkInSlot(assignmentId, visitId,
                command.doctorProfileId(), reservation.durationMinutes(), reservation.startTime(),
                reservation.occupiedUntil(), arrivedAt));
        audit.careAssignment(visitId, assignmentId, command.actorAccountId(), "RESERVED", "WALK_IN_SLOT",
                null, reservation.occupiedUntil(), arrivedAt, command.correlationId());
        // A fee walk-in waits unnumbered until billing reports the fee paid; a free one is numbered at once.
        if (fee.signum() > 0) {
            examQueue.createPendingPayment(visitId, command.doctorProfileId(), command.serviceId(), arrivedAt);
        } else {
            examQueue.enqueueWaiting(visitId, command.doctorProfileId(), command.serviceId(), arrivedAt);
        }

        return result(visit);
    }

    /** Response built from the stored queue row, so a replay shows the walk-in's current state. */
    private CreatedWalkInVisit result(ClinicVisitJpaEntity visit) {
        ExamQueueEntry entry = examQueue.find(visit.getId())
                .orElseThrow(() -> new VisitOperationException("VISIT_LINK_CONFLICT"));
        UUID doctorProfileId = entry.doctorProfileId();
        String doctorName = doctorProfiles.findDoctorNames(List.of(doctorProfileId)).get(doctorProfileId);
        String roomLabel = entry.roomId() == null ? null
                : rooms.findById(entry.roomId()).map(VisitRoomJpaEntity::getDisplayLabel).orElse(null);
        BigDecimal fee = catalog.getService(entry.serviceId()).getPrice();
        return new CreatedWalkInVisit(visit.getId(), visit.getPatientProfileId(), visit.getPriorAppointmentId(),
                visit.getArrivedAt(), entry.examStatus(), entry.queueNumber(), doctorName, roomLabel, fee);
    }

    private SlotReservation requireAvailableSlot(CreateWalkInVisitCommand command, Instant now) {
        if (command.shiftId() == null || command.startTime() == null) {
            throw new VisitOperationException("SLOT_UNAVAILABLE");
        }
        ClinicServiceBookingQueryService.BookableService service;
        try {
            service = bookingServices.findActiveService(command.serviceId(),
                    ClinicServiceBookingQueryService.BookingAudience.RECEPTIONIST);
        } catch (RuntimeException unavailable) {
            throw new VisitOperationException("VALIDATION_FAILED", unavailable);
        }
        int duration = wholeMinutes(service.consultationDuration(), false);
        int buffer = wholeMinutes(service.bufferDuration(), true);
        Instant startsAt = command.startTime().toInstant();
        LocalDate date = LocalDate.ofInstant(startsAt, bookingProperties.clinicTimeZone());
        LocalDate today = LocalDate.ofInstant(now, bookingProperties.clinicTimeZone());
        if (!date.equals(today)) throw new VisitOperationException("BOOKING_WINDOW_VIOLATION");
        Instant occupiedUntil = startsAt.plusSeconds((duration + (long) buffer) * 60L);
        try {
            slotEngine.lockShiftForBooking(command.doctorProfileId(), startsAt, occupiedUntil);
            var slot = slotEngine.generate(new SlotAvailabilityRequest(java.util.Set.of(command.doctorProfileId()),
                            date, date, SlotServiceContext.current(command.serviceId(), service.consultationDuration(),
                            service.bufferDuration()))).stream()
                    .filter(candidate -> startsAt.equals(candidate.startTime()))
                    .filter(candidate -> command.shiftId().equals(candidate.shiftId()))
                    .findFirst()
                    .orElseThrow(() -> new VisitOperationException("SLOT_UNAVAILABLE"));
        return new SlotReservation(slot.startTime(), slot.occupiedUntil(), duration);
        } catch (VisitOperationException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw new VisitOperationException("SLOT_UNAVAILABLE", exception);
        }
    }

    private static int wholeMinutes(Duration duration, boolean allowZero) {
        if (duration == null || duration.isNegative() || (!allowZero && duration.isZero())
                || duration.getNano() != 0 || duration.getSeconds() % 60 != 0) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        try {
            return Math.toIntExact(duration.toMinutes());
        } catch (ArithmeticException exception) {
            throw new VisitOperationException("VALIDATION_FAILED", exception);
        }
    }

    /** The walk-in service must be active and EXAMINATION; returns its price (0 means a free walk-in). */
    private BigDecimal requireExaminationFee(UUID serviceId) {
        ClinicService service;
        try {
            service = catalog.getService(serviceId);
        } catch (ClinicServiceException unknownService) {
            throw new VisitOperationException("VALIDATION_FAILED", unknownService);
        }
        if (!service.isActive() || service.getType() != ClinicServiceType.EXAMINATION) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return service.getPrice();
    }

    private static void validate(CreateWalkInVisitCommand command) {
        if (command == null || command.actorAccountId() == null || command.actorRole() == null
                || command.patientProfileId() == null || command.doctorProfileId() == null
                || command.serviceId() == null || command.shiftId() == null || command.startTime() == null
                || command.idempotencyKey() == null
                || command.idempotencyKey().isBlank() || command.idempotencyKey().trim().length() > 128
                || command.correlationId() == null || command.correlationId().isBlank()
                || command.correlationId().length() > 128) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
    }

    private static String fingerprint(CreateWalkInVisitCommand command) {
        String canonicalRequest = "visit-walk-in-v3\n" + command.actorAccountId() + "\n"
                + command.patientProfileId() + "\n"
                + (command.priorAppointmentId() == null ? "" : command.priorAppointmentId().toString()) + "\n"
                + command.doctorProfileId() + "\n" + command.serviceId() + "\n" + command.shiftId() + "\n"
                + command.startTime().toInstant();
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(canonicalRequest.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException impossible) {
            throw new ExceptionInInitializerError(impossible);
        }
    }

    private static boolean hasConstraint(Throwable error, String expectedConstraint) {
        for (Throwable current = error; current != null; current = current.getCause()) {
            if (current instanceof ConstraintViolationException violation
                    && expectedConstraint.equals(violation.getConstraintName())) return true;
            if (current instanceof java.sql.SQLException sql) {
                for (java.sql.SQLException next = sql; next != null; next = next.getNextException()) {
                    if (next.getMessage() != null && next.getMessage().contains(expectedConstraint)) return true;
                }
            }
        }
        return false;
    }

    private record SlotReservation(Instant startTime, Instant occupiedUntil, int durationMinutes) { }
}
