package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.appointment.model.CheckInAppointment;
import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.ArrivalResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.ArrivalWorklistResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.model.dto.response.PatientQrCheckInResponse;
import fu.fa26.sep490.g58.otcms_be.appointment.model.entity.AppointmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentCheckInRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentJpaRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentArrivalApplicationService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CheckInAppointmentCommand;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CheckInAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.ClinicArrivalProofService;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import fu.fa26.sep490.g58.otcms_be.visit.service.AppointmentArrivalClaimStore;
import fu.fa26.sep490.g58.otcms_be.visit.service.AppointmentArrivalClaimStore.ArrivalClaim;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionWorkflowService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.ExamQueueTicket;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AppointmentArrivalApplicationServiceImpl implements AppointmentArrivalApplicationService {
    private static final Set<String> STATES = Set.of("PENDING", "LATE", "EARLY");
    private final CoordinationGuardService guard;
    private final AppointmentCheckInRepository checkIns;
    private final AppointmentJpaRepository appointments;
    private final CheckInAppointmentService checkIn;
    private final ReceptionWorkflowService reception;
    private final ReceptionCounterQueueService counterQueue;
    private final AuthorizePatientProfileService patientAuthorization;
    private final AppointmentArrivalClaimStore arrivals;
    private final ClinicArrivalProofService proofs;
    private final AppointmentBookingProperties booking;
    private final Clock clock;

    @Autowired
    public AppointmentArrivalApplicationServiceImpl(CoordinationGuardService guard,
            AppointmentCheckInRepository checkIns, AppointmentJpaRepository appointments,
            CheckInAppointmentService checkIn, ReceptionWorkflowService reception,
            ReceptionCounterQueueService counterQueue,
            AuthorizePatientProfileService patientAuthorization, AppointmentArrivalClaimStore arrivals,
            ClinicArrivalProofService proofs, AppointmentBookingProperties booking, Clock clock) {
        this.guard = guard;
        this.checkIns = checkIns;
        this.appointments = appointments;
        this.checkIn = checkIn;
        this.reception = reception;
        this.counterQueue = counterQueue;
        this.patientAuthorization = patientAuthorization;
        this.arrivals = arrivals;
        this.proofs = proofs;
        this.booking = booking;
        this.clock = clock;
    }

    public AppointmentArrivalApplicationServiceImpl(CoordinationGuardService guard,
            AppointmentCheckInRepository checkIns, AppointmentJpaRepository appointments,
            CheckInAppointmentService checkIn, ReceptionWorkflowService reception,
            AuthorizePatientProfileService patientAuthorization, AppointmentArrivalClaimStore arrivals,
            ClinicArrivalProofService proofs, AppointmentBookingProperties booking, Clock clock) {
        this(guard, checkIns, appointments, checkIn, reception, null, patientAuthorization, arrivals, proofs, booking,
                clock);
    }

    @Override
    @Transactional
    public PatientQrCheckInResponse recordQr(UUID appointmentId, UUID accountId, String proof,
            String correlationId) {
        validateIds(appointmentId, accountId);
        try {
            Instant now = Instant.now(clock);
            proofs.validate(proof, now);
            guard.acquire();
            CheckInAppointment appointment = lock(appointmentId);
            // BR-16: the appointment's own patient, or a dependent of the caller through a confirmed care relationship.
            UUID patientProfileId = authorizedPatientProfile(accountId, appointment.patientProfileId());
            var existing = find(appointmentId);
            ArrivalClaim claim;
            if (existing.isPresent()) {
                if (!patientProfileId.equals(existing.get().patientProfileId())) {
                    throw new AppointmentBookingException("VISIT_LINK_CONFLICT");
                }
                claim = existing.get();
                if (hasStartedVisit(appointment)) {
                    if (!reception.hasConsistentCheckInEvidence(appointmentId, patientProfileId,
                            appointment.visitId())) {
                        throw new AppointmentBookingException("VISIT_LINK_CONFLICT");
                    }
                    return qrResponse(claim, appointment.startTime(), appointment.status(),
                            appointment.visitId(), null, true,
                            reception.findExamQueueTicket(appointment.visitId()).orElse(null));
                }
                if (!"CONFIRMED".equals(appointment.status())) {
                    throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
                }
            } else {
                requireRecordable(appointment);
                claim = record(appointmentId, patientProfileId, accountId, "PATIENT_QR", null, now);
            }

            // Clinic-day and exam-fee rules are enforced inside the check-in transaction, shared with the counter path.
            // If the exam fee is unpaid (MSG-94), automatically issue a reception counter queue number (1, 2, 3...)
            // instead of failing, so the patient waits for the receptionist to call them for payment.
            try {
                var checkedIn = checkIn.checkIn(appointmentId, new CheckInAppointmentCommand(accountId,
                        patientProfileId, "patient-qr:" + appointmentId, correlationId));
                return qrResponse(claim, appointment.startTime(), "CHECKED_IN", checkedIn.visitId(),
                        checkedIn.checkedInAt(), true, checkedIn.queueTicket());
            } catch (AppointmentBookingException unpaidOrBlocked) {
                if ("MSG-94".equals(unpaidOrBlocked.code()) && counterQueue != null) {
                    var counterTicket = counterQueue.ensureQueuedForAppointment(appointmentId, null, claim.arrivedAt());
                    return new PatientQrCheckInResponse(
                            claim.appointmentId(),
                            claim.patientProfileId(),
                            claim.source(),
                            state(claim.arrivedAt(), appointment.startTime()),
                            claim.arrivedAt(),
                            claim.recordedAt(),
                            appointment.status(),
                            null,
                            null,
                            false,
                            counterTicket.queueNumber(),
                            null,
                            null);
                }
                throw unpaidOrBlocked;
            }
        } catch (DataAccessException exception) {
            throw new AppointmentBookingException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    @Override
    @Transactional
    public ArrivalResponse recordManual(UUID appointmentId, UUID accountId, String reason) {
        validateIds(appointmentId, accountId);
        String cleanReason = reason == null ? "" : reason.trim();
        if (cleanReason.isEmpty() || cleanReason.length() > 500) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        try {
            guard.acquire();
            CheckInAppointment appointment = lock(appointmentId);
            var existing = find(appointmentId);
            if (existing.isPresent()) {
                if (!appointment.patientProfileId().equals(existing.get().patientProfileId())) {
                    throw new AppointmentBookingException("VISIT_LINK_CONFLICT");
                }
                return response(existing.get(), appointment.startTime());
            }
            requireRecordable(appointment);
            Instant now = Instant.now(clock);
            ArrivalClaim claim = record(appointmentId, appointment.patientProfileId(), accountId,
                    "RECEPTIONIST", cleanReason, now);
            if (counterQueue != null) {
                counterQueue.ensureQueuedForAppointment(appointmentId, null, now);
            }
            return response(claim, appointment.startTime());
        } catch (DataAccessException exception) {
            throw new AppointmentBookingException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public ArrivalWorklistResponse list(LocalDate clinicDate, String requestedState, String cursor, int size) {
        if (clinicDate == null || clinicDate.getYear() < 1900 || clinicDate.getYear() > 2200
                || size < 1 || size > 100
                || (requestedState != null && !STATES.contains(requestedState))) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        DecodedArrivalCursor decoded = decodeCursor(cursor);
        Instant from = clinicDate.atStartOfDay(booking.clinicTimeZone()).toInstant();
        Instant to = clinicDate.plusDays(1).atStartOfDay(booking.clinicTimeZone()).toInstant();
        try {
            List<ArrivalResponse> matching = new ArrayList<>();
            Instant scanCursorAt = decoded == null ? null : decoded.arrivedAt();
            UUID scanCursorId = decoded == null ? null : decoded.appointmentId();
            int scanSize = 500;
            int requiredMatches = size + 1;
            List<ArrivalClaim> claims;
            do {
                claims = arrivals.list(from, to, scanCursorAt, scanCursorId, scanSize);
                for (ArrivalClaim claim : claims) {
                    AppointmentJpaEntity appointment = appointments.findById(claim.appointmentId()).orElse(null);
                    if (appointment == null || !appointment.getPatientProfileId().equals(claim.patientProfileId())) continue;
                    String state = state(claim.arrivedAt(), appointment.getStartTime());
                    if (!"LATE".equals(state)
                            && (!"CONFIRMED".equals(appointment.getStatus()) || appointment.getVisitId() != null)) continue;
                    if (requestedState != null && !requestedState.equals(state)) continue;
                    matching.add(new ArrivalResponse(claim.appointmentId(), claim.patientProfileId(), claim.source(),
                            state, claim.arrivedAt(), claim.recordedAt()));
                    if (matching.size() >= requiredMatches) break;
                }
                if (!claims.isEmpty()) {
                    ArrivalClaim last = claims.getLast();
                    scanCursorAt = last.arrivedAt();
                    scanCursorId = last.appointmentId();
                }
            } while (claims.size() == scanSize && matching.size() < requiredMatches);
            boolean hasMore = matching.size() > size;
            List<ArrivalResponse> items = hasMore ? List.copyOf(matching.subList(0, size)) : List.copyOf(matching);
            String nextCursor = hasMore && !items.isEmpty()
                    ? encodeCursor(items.getLast().arrivedAt(), items.getLast().appointmentId())
                    : null;
            return new ArrivalWorklistResponse(clinicDate, size, nextCursor, hasMore, items);
        } catch (DataAccessException exception) {
            throw new AppointmentBookingException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    private static DecodedArrivalCursor decodeCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) return null;
        try {
            if (cursor.length() > 256) throw new IllegalArgumentException();
            String raw = new String(java.util.Base64.getUrlDecoder().decode(cursor.trim()),
                    java.nio.charset.StandardCharsets.UTF_8);
            int sep = raw.indexOf('|');
            if (sep <= 0 || sep == raw.length() - 1) throw new IllegalArgumentException();
            return new DecodedArrivalCursor(Instant.parse(raw.substring(0, sep)), UUID.fromString(raw.substring(sep + 1)));
        } catch (IllegalArgumentException | java.time.format.DateTimeParseException ex) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
    }

    private static String encodeCursor(Instant arrivedAt, UUID appointmentId) {
        String raw = arrivedAt.toString() + "|" + appointmentId;
        return java.util.Base64.getUrlEncoder().withoutPadding()
                .encodeToString(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    private record DecodedArrivalCursor(Instant arrivedAt, UUID appointmentId) { }

    private CheckInAppointment lock(UUID appointmentId) {
        try {
            return checkIns.findForUpdate(appointmentId)
                    .orElseThrow(() -> new AppointmentBookingException("APPOINTMENT_NOT_FOUND"));
        } catch (DataAccessException exception) {
            throw new AppointmentBookingException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    private UUID authorizedPatientProfile(UUID accountId, UUID appointmentPatientProfileId) {
        try {
            return patientAuthorization.authorize(accountId, appointmentPatientProfileId).patientProfileId();
        } catch (PatientAuthorizationDeniedException denied) {
            throw new AppointmentBookingException("ACCESS_DENIED", denied);
        }
    }

    private ArrivalClaim record(UUID appointmentId, UUID patientId, UUID actorId, String source,
            String reason, Instant now) {
        try {
            return arrivals.record(appointmentId, patientId, actorId, source, reason, now);
        } catch (VisitOperationException exception) {
            throw new AppointmentBookingException(exception.code(), exception);
        } catch (DataAccessException exception) {
            throw new AppointmentBookingException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    private java.util.Optional<ArrivalClaim> find(UUID appointmentId) {
        try {
            return arrivals.find(appointmentId);
        } catch (VisitOperationException exception) {
            throw new AppointmentBookingException(exception.code(), exception);
        } catch (DataAccessException exception) {
            throw new AppointmentBookingException("DEPENDENCY_UNAVAILABLE", exception);
        }
    }

    private void requireRecordable(CheckInAppointment appointment) {
        if (!"CONFIRMED".equals(appointment.status()) || appointment.visitId() != null) {
            throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
        }
    }

    private ArrivalResponse response(ArrivalClaim claim, Instant appointmentStart) {
        return new ArrivalResponse(claim.appointmentId(), claim.patientProfileId(), claim.source(),
                state(claim.arrivedAt(), appointmentStart), claim.arrivedAt(), claim.recordedAt());
    }

    private PatientQrCheckInResponse qrResponse(ArrivalClaim claim, Instant appointmentStart,
            String appointmentStatus, UUID visitId, Instant checkedInAt, boolean checkedIn, ExamQueueTicket ticket) {
        return new PatientQrCheckInResponse(claim.appointmentId(), claim.patientProfileId(),
                claim.source(), state(claim.arrivedAt(), appointmentStart),
                claim.arrivedAt(), claim.recordedAt(), appointmentStatus, visitId, checkedInAt, checkedIn,
                ticket == null ? null : ticket.queueNumber(), ticket == null ? null : ticket.doctorName(),
                ticket == null ? null : ticket.roomLabel());
    }

    private boolean hasStartedVisit(CheckInAppointment appointment) {
        return appointment.visitId() != null
                && Set.of("CHECKED_IN", "IN_PROGRESS", "COMPLETED").contains(appointment.status());
    }

    private String state(Instant arrivedAt, Instant appointmentStart) {
        Instant early = appointmentStart.minus(booking.checkInEarlyMinutes(), ChronoUnit.MINUTES);
        Instant late = appointmentStart.plus(booking.checkInLateGraceMinutes(), ChronoUnit.MINUTES);
        if (arrivedAt.isBefore(early)) return "EARLY";
        return arrivedAt.isAfter(late) ? "LATE" : "PENDING";
    }

    private static void validateIds(UUID appointmentId, UUID accountId) {
        if (appointmentId == null || accountId == null) throw new AppointmentBookingException("VALIDATION_FAILED");
    }
}
