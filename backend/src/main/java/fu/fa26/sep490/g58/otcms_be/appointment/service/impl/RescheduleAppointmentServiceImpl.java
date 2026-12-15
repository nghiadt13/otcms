package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentAuditEntries;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.appointment.model.CreatedAppointment;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentRescheduleRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentRescheduleCountQueryService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.RescheduleAppointmentCommand;
import fu.fa26.sep490.g58.otcms_be.appointment.service.RescheduleAppointmentService;

import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotServiceContext;
import fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalVisitOrderQueryService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitWorkflowException;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitScheduledCareService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class RescheduleAppointmentServiceImpl implements RescheduleAppointmentService {
    private static final long MAX_RESCHEDULE_HORIZON_DAYS = 7;

    private final AuditLogWriter auditLogWriter;
    private final CoordinationGuardService guard;
    private final AppointmentRescheduleRepository appointments;
    private final AuthorizePatientProfileService patientAuthorization;
    private final GenerateAvailableSlotsService slotEngine;
    private final AppointmentBookingProperties properties;
    private final Clock clock;
    private final NotificationPublisher notifications;
    private final StaffAvailabilityProviderQueryService doctors;
    private final ServiceDoctorAssignmentQueryService assignments;
    private final AppointmentInvoicePaidStatusQueryService invoicePaidStatus;
    private final AppointmentRescheduleCountQueryService rescheduleCounts;
    private final VisitScheduledCareService visitScheduledCare;
    private final ClinicalVisitOrderQueryService clinicalOrders;
    private fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository patientSessionOccupancy;

    @Autowired(required = false)
    public void setPatientSessionOccupancy(
            fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository patientSessionOccupancy) {
        this.patientSessionOccupancy = patientSessionOccupancy;
    }

    public RescheduleAppointmentServiceImpl(CoordinationGuardService guard, AppointmentRescheduleRepository appointments,
            AuthorizePatientProfileService patientAuthorization, GenerateAvailableSlotsService slotEngine,
            AppointmentBookingProperties properties, Clock clock,
            NotificationPublisher notifications, StaffAvailabilityProviderQueryService doctors, AuditLogWriter auditLogWriter,
            ServiceDoctorAssignmentQueryService assignments, AppointmentInvoicePaidStatusQueryService invoicePaidStatus,
            AppointmentRescheduleCountQueryService rescheduleCounts) {
        this(guard, appointments, patientAuthorization, slotEngine, properties, clock, notifications, doctors,
                auditLogWriter, assignments, invoicePaidStatus, rescheduleCounts, null, ignored -> List.of());
    }

    @Autowired
    public RescheduleAppointmentServiceImpl(CoordinationGuardService guard, AppointmentRescheduleRepository appointments,
            AuthorizePatientProfileService patientAuthorization, GenerateAvailableSlotsService slotEngine,
            AppointmentBookingProperties properties, Clock clock,
            NotificationPublisher notifications, StaffAvailabilityProviderQueryService doctors, AuditLogWriter auditLogWriter,
            ServiceDoctorAssignmentQueryService assignments, AppointmentInvoicePaidStatusQueryService invoicePaidStatus,
            AppointmentRescheduleCountQueryService rescheduleCounts,
            VisitScheduledCareService visitScheduledCare,
            ClinicalVisitOrderQueryService clinicalOrders) {
        this.assignments = assignments;
        this.auditLogWriter = auditLogWriter;
        this.guard = guard;
        this.appointments = appointments;
        this.patientAuthorization = patientAuthorization;
        this.slotEngine = slotEngine;
        this.properties = properties;
        this.clock = clock;
        this.notifications = notifications;
        this.doctors = doctors;
        this.invoicePaidStatus = invoicePaidStatus;
        this.rescheduleCounts = rescheduleCounts;
        this.visitScheduledCare = visitScheduledCare;
        this.clinicalOrders = clinicalOrders;
    }

    @Override
    @Transactional
    public CreatedAppointment reschedule(UUID appointmentId, RescheduleAppointmentCommand command) {
        boolean isPatient = command != null && command.actor() == RescheduleAppointmentCommand.Actor.PATIENT;
        boolean impactedByUnavailability = isPatient && appointmentId != null
                && appointments.hasUnavailabilityImpact(appointmentId);
        String normalizedReason = command == null || command.reason() == null ? null : command.reason().trim();
        if (isPatient && normalizedReason != null && normalizedReason.isEmpty()) {
            normalizedReason = null;
        }
        if (appointmentId == null || command == null || command.actorAccountId() == null || command.actor() == null
                || command.startTime() == null || command.correlationId() == null
                || command.correlationId().isBlank() || command.correlationId().length() > 128
                || (!isPatient && (normalizedReason == null || normalizedReason.isEmpty() || normalizedReason.length() > 1000))
                || (normalizedReason != null && normalizedReason.length() > 1000)) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        guard.acquire();
        var current = appointments.findForUpdate(appointmentId)
                .orElseThrow(() -> new AppointmentBookingException("APPOINTMENT_NOT_FOUND"));
        if (isPatient && !impactedByUnavailability) {
            try {
                patientAuthorization.authorize(command.actorAccountId(), current.patientProfileId());
            } catch (PatientAuthorizationDeniedException denied) {
                throw new AppointmentBookingException("APPOINTMENT_NOT_FOUND", denied);
            }
        }
        String status = current.status();
        boolean fromVisit = "CHECKED_IN".equals(status) || "IN_PROGRESS".equals(status);
        if ("CONFIRMED".equals(status)) {
            // always allowed (subject to patient checks below)
        } else if ("NO_SHOW".equals(status) && !isPatient) {
            boolean paid = Boolean.TRUE.equals(
                    invoicePaidStatus.paidStatus(List.of(appointmentId)).get(appointmentId));
            if (!paid) throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
        } else if (fromVisit && !isPatient) {
            if (current.visitId() != null && !clinicalOrders.findByVisit(current.visitId()).isEmpty()) {
                throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
            }
        } else {
            throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
        }
        Instant now = Instant.now(clock);
        if (isPatient && !impactedByUnavailability) {
            if (rescheduleCounts.countPatientReschedules(appointmentId)
                    >= AppointmentRescheduleCountQueryService.MAX_PATIENT_RESCHEDULES) {
                throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
            }
            if (current.startTime().isBefore(now.plus(properties.patientChangeDeadlineMinutes(), ChronoUnit.MINUTES))) {
                throw new AppointmentBookingException("APPOINTMENT_CHANGE_TOO_LATE");
            }
        }
        Instant start = command.startTime().toInstant();
        if (isPatient ? !start.isAfter(now) : start.isBefore(now)) {
            throw new AppointmentBookingException("BOOKING_TIME_IN_PAST");
        }
        LocalDateTime clinicStart = LocalDateTime.ofInstant(start, properties.clinicTimeZone());
        if (clinicStart.getSecond() != 0 || clinicStart.getNano() != 0) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        LocalDate today = LocalDate.ofInstant(now, properties.clinicTimeZone());
        long maxHorizon = Math.min(MAX_RESCHEDULE_HORIZON_DAYS, properties.maxHorizonDays());
        if (clinicStart.toLocalDate().isBefore(today)
                || clinicStart.toLocalDate().isAfter(today.plusDays(maxHorizon))) {
            throw new AppointmentBookingException("BOOKING_WINDOW_VIOLATION");
        }
        LocalDate targetDate = clinicStart.toLocalDate();
        if (isPatient && !impactedByUnavailability) {
            LocalDate currentDate = LocalDate.ofInstant(current.startTime(), properties.clinicTimeZone());
            LocalDate weekStart = currentDate.with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
            LocalDate weekEnd = currentDate.with(java.time.temporal.TemporalAdjusters.nextOrSame(java.time.DayOfWeek.SUNDAY));
            if (targetDate.isBefore(weekStart) || targetDate.isAfter(weekEnd)) {
                throw new AppointmentBookingException("BOOKING_WINDOW_VIOLATION");
            }
        }
        if (patientSessionOccupancy != null) {
            Instant sessionFrom = clinicStart.toLocalTime().isBefore(java.time.LocalTime.NOON)
                    ? targetDate.atStartOfDay(properties.clinicTimeZone()).toInstant()
                    : targetDate.atTime(java.time.LocalTime.NOON).atZone(properties.clinicTimeZone()).toInstant();
            Instant sessionTo = clinicStart.toLocalTime().isBefore(java.time.LocalTime.NOON)
                    ? targetDate.atTime(java.time.LocalTime.NOON).atZone(properties.clinicTimeZone()).toInstant()
                    : targetDate.plusDays(1).atStartOfDay(properties.clinicTimeZone()).toInstant();
            if (patientSessionOccupancy.existsActiveBookingInSession(
                    current.patientProfileId(), sessionFrom, sessionTo, current.id())) {
                throw new AppointmentBookingException("PATIENT_SESSION_BOOKING_LIMIT");
            }
        }
        UUID doctorId = command.doctorId() == null ? current.doctorProfileId() : command.doctorId();
        if (isPatient && doctorId.equals(current.doctorProfileId()) && start.equals(current.startTime())) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        if (!assignments.findActiveDoctorProfileIds(current.serviceId()).contains(doctorId)
                || doctors.findAcceptingDoctorsInActiveDirectory().stream().noneMatch(d -> d.doctorProfileId().equals(doctorId))) {
            throw new AppointmentBookingException("DOCTOR_NOT_ELIGIBLE");
        }
        var requested = new SlotAvailabilityRequest(Set.of(doctorId), targetDate, targetDate,
                SlotServiceContext.snapshot(current.serviceId(), current.durationMinutes(), current.bufferMinutes(),
                        current.id(), current.patientProfileId()));
        slotEngine.lockShiftForBooking(doctorId, start,
                start.plusSeconds((current.durationMinutes() + (long) current.bufferMinutes()) * 60L));
        var slot = slotEngine.generate(requested).stream().filter(candidate -> candidate.doctorProfileId().equals(doctorId) && candidate.startTime().equals(start))
                .findFirst().orElseThrow(() -> new AppointmentBookingException("DOCTOR_NOT_ELIGIBLE"));
        if (fromVisit && current.visitId() != null && visitScheduledCare != null) {
            try {
                visitScheduledCare.cancelVisitForReschedule(new VisitScheduledCareService.ScheduledCareCommand(
                        current.id(), current.visitId(), current.patientProfileId(), current.doctorProfileId(),
                        current.endTime(), now, command.actorAccountId(), current.durationMinutes(),
                        command.correlationId()));
            } catch (VisitWorkflowException failure) {
                throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE", failure);
            }
        }
        var changed = appointments.reschedule(current, doctorId, slot.startTime(), slot.endTime(), command.actorAccountId(),
                command.actor().name(), normalizedReason, now, command.correlationId());
        AppointmentAuditEntries.record(auditLogWriter, AppointmentAuditEntries.changed(current.id(), command.actorAccountId(),
                command.actor().name(), "RESCHEDULED", status, "CONFIRMED", current.doctorProfileId(),
                doctorId, current.startTime(), slot.startTime(), current.endTime(), slot.endTime(),
                null, null, normalizedReason, null, now), command.correlationId());
        notifications.publishToPatient(current.patientProfileId(), NotificationMessages.appointmentRescheduled(
                current.id(), slot.startTime(), doctors.findDoctorDisplayName(doctorId).orElse("")));
        return changed;
    }
}
