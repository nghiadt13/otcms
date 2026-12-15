package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentAuditEntries;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;
import fu.fa26.sep490.g58.otcms_be.appointment.model.CreatedAppointment;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentJpaRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CreateAppointmentCommand;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CreateAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.billing.service.InvoiceService;

import fu.fa26.sep490.g58.otcms_be.appointment.model.AppointmentBooking;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotServiceContext;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ClinicServiceBookingQueryService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/** @ears REQ-BOOK-003 REQ-BOOK-005 REQ-BOOK-006 REQ-BOOK-010–018 */
@Service
public class CreateAppointmentServiceImpl implements CreateAppointmentService {
    private final AuditLogWriter auditLogWriter;
    private final CoordinationGuardService coordinationGuard;
    private final PatientProfileDirectory currentPatientProfile;
    private final AuthorizePatientProfileService patientAuthorization;
    private final ClinicServiceBookingQueryService services;
    private final StaffAvailabilityProviderQueryService providers;
    private final ServiceDoctorAssignmentQueryService assignments;
    private final GenerateAvailableSlotsService slotEngine;
    private final AppointmentJpaRepository appointments;
    private final AppointmentBookingProperties properties;
    private final Clock clock;
    private final NotificationPublisher notifications;
    private fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository patientSessionOccupancy;

    @Autowired(required = false)
    public void setPatientSessionOccupancy(
            fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository patientSessionOccupancy) {
        this.patientSessionOccupancy = patientSessionOccupancy;
    }
    private final InvoiceService invoices;
    /** Null in plain unit tests (no transaction manager): the body then simply runs without a transaction. */
    private final TransactionTemplate transaction;

    public CreateAppointmentServiceImpl(CoordinationGuardService coordinationGuard,
            PatientProfileDirectory currentPatientProfile, AuthorizePatientProfileService patientAuthorization,
            ClinicServiceBookingQueryService services, StaffAvailabilityProviderQueryService providers,
            ServiceDoctorAssignmentQueryService assignments, GenerateAvailableSlotsService slotEngine,
            AppointmentJpaRepository appointments, AppointmentBookingProperties properties, Clock clock,
            NotificationPublisher notifications, InvoiceService invoices, AuditLogWriter auditLogWriter) {
        this(coordinationGuard, currentPatientProfile, patientAuthorization, services, providers, assignments,
                slotEngine, appointments, properties, clock, notifications, invoices, null, auditLogWriter);
    }

    @Autowired
    public CreateAppointmentServiceImpl(CoordinationGuardService coordinationGuard,
            PatientProfileDirectory currentPatientProfile, AuthorizePatientProfileService patientAuthorization,
            ClinicServiceBookingQueryService services, StaffAvailabilityProviderQueryService providers,
            ServiceDoctorAssignmentQueryService assignments, GenerateAvailableSlotsService slotEngine,
            AppointmentJpaRepository appointments, AppointmentBookingProperties properties, Clock clock,
            NotificationPublisher notifications, InvoiceService invoices,
            PlatformTransactionManager transactionManager, AuditLogWriter auditLogWriter) {
        this.auditLogWriter = auditLogWriter;
        this.transaction = transactionManager == null ? null : new TransactionTemplate(transactionManager);
        this.invoices = invoices;
        this.coordinationGuard = coordinationGuard;
        this.currentPatientProfile = currentPatientProfile;
        this.patientAuthorization = patientAuthorization;
        this.services = services;
        this.providers = providers;
        this.assignments = assignments;
        this.slotEngine = slotEngine;
        this.appointments = appointments;
        this.properties = properties;
        this.clock = clock;
        this.notifications = notifications;
    }

    /** Booking never waits for payment (D7): the appointment is CONFIRMED at once and its exam-fee invoice opens with it. */
    @Override
    public CreatedAppointment create(CreateAppointmentCommand command) {
        validate(command);
        return inTransaction(() -> createInTransaction(command));
    }

    private <T> T inTransaction(Supplier<T> work) {
        return transaction == null ? work.get() : transaction.execute(status -> work.get());
    }

    private CreatedAppointment createInTransaction(CreateAppointmentCommand command) {
        coordinationGuard.acquire();
        Instant now = Instant.now(clock);
        UUID patientProfileId = resolvePatient(command);
        LocalDateTime clinicStart = LocalDateTime.ofInstant(command.startTime().toInstant(), properties.clinicTimeZone());
        Instant start = command.startTime().toInstant();
        if (start.isBefore(now)) throw new AppointmentBookingException("BOOKING_TIME_IN_PAST");
        if (clinicStart.getSecond() != 0 || clinicStart.getNano() != 0) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        LocalDate startDate = clinicStart.toLocalDate();
        LocalDate clinicToday = LocalDate.ofInstant(now, properties.clinicTimeZone());
        if (startDate.isBefore(clinicToday) || startDate.isAfter(clinicToday.plusDays(properties.maxHorizonDays()))) {
            throw new AppointmentBookingException("BOOKING_WINDOW_VIOLATION");
        }
        if (patientSessionOccupancy != null) {
            Instant sessionFrom = clinicStart.toLocalTime().isBefore(java.time.LocalTime.NOON)
                    ? startDate.atStartOfDay(properties.clinicTimeZone()).toInstant()
                    : startDate.atTime(java.time.LocalTime.NOON).atZone(properties.clinicTimeZone()).toInstant();
            Instant sessionTo = clinicStart.toLocalTime().isBefore(java.time.LocalTime.NOON)
                    ? startDate.atTime(java.time.LocalTime.NOON).atZone(properties.clinicTimeZone()).toInstant()
                    : startDate.plusDays(1).atStartOfDay(properties.clinicTimeZone()).toInstant();
            if (patientSessionOccupancy.existsActiveBookingInSession(patientProfileId, sessionFrom, sessionTo, null)) {
                throw new AppointmentBookingException("PATIENT_SESSION_BOOKING_LIMIT");
            }
        }

        ClinicServiceBookingQueryService.BookingAudience audience = command.actor() == CreateAppointmentCommand.Actor.PATIENT
                ? ClinicServiceBookingQueryService.BookingAudience.PUBLIC_PATIENT : ClinicServiceBookingQueryService.BookingAudience.RECEPTIONIST;
        ClinicServiceBookingQueryService.BookableService service;
        try {
            service = services.findActiveService(command.serviceId(), audience);
        } catch (RuntimeException exception) {
            if ("SERVICE_NOT_BOOKABLE".equals(exception.getMessage())) {
                throw new AppointmentBookingException("SERVICE_NOT_BOOKABLE", exception);
            }
            throw exception;
        }
        int durationMinutes = wholeMinutes(service.consultationDuration(), false);
        int bufferMinutes = wholeMinutes(service.bufferDuration(), true);

        boolean eligibleDoctor = providers.findAcceptingDoctorsInActiveDirectory().stream()
                .filter(provider -> provider.doctorProfileId().equals(command.doctorProfileId()))
                .anyMatch(provider -> command.actor() != CreateAppointmentCommand.Actor.PATIENT
                        || provider.publiclyVisible());
        if (!eligibleDoctor || !assignments.findActiveDoctorProfileIds(service.serviceId())
                .contains(command.doctorProfileId())) {
            throw new AppointmentBookingException("DOCTOR_NOT_ELIGIBLE");
        }

        var candidateRequest = new SlotAvailabilityRequest(Set.of(command.doctorProfileId()), startDate, startDate,
                SlotServiceContext.current(service.serviceId(), service.consultationDuration(), service.bufferDuration()));
        slotEngine.lockShiftForBooking(command.doctorProfileId(), start,
                start.plusSeconds((durationMinutes + (long) bufferMinutes) * 60L));
        var availableSlot = slotEngine.generate(candidateRequest).stream()
                .filter(slot -> slot.startTime().equals(start))
                .findFirst()
                .orElseThrow(() -> new AppointmentBookingException("SLOT_UNAVAILABLE"));
        if (command.shiftId() != null && !command.shiftId().equals(availableSlot.shiftId())) {
            throw new AppointmentBookingException("SLOT_UNAVAILABLE");
        }

        AppointmentBooking booking = new AppointmentBooking(UUID.randomUUID(), patientProfileId, service.serviceId(),
                command.doctorProfileId(), command.actor() == CreateAppointmentCommand.Actor.PATIENT
                        ? AppointmentBooking.BookingSource.PATIENT_ONLINE
                        : AppointmentBooking.BookingSource.RECEPTIONIST_ASSISTED,
                command.purpose(), availableSlot.startTime(), availableSlot.endTime(), durationMinutes, bufferMinutes,
                command.actorAccountId(), command.actor() == CreateAppointmentCommand.Actor.PATIENT
                        ? AppointmentBooking.ActorType.PATIENT : AppointmentBooking.ActorType.RECEPTIONIST,
                now, command.correlationId());
        var created = appointments.save(booking);
        AppointmentAuditEntries.record(auditLogWriter, AppointmentAuditEntries.created(booking), booking.correlationId());
        invoices.openForBooking(booking.id(), command.actorAccountId());
        notifications.publishToPatient(patientProfileId, NotificationMessages.appointmentBooked(booking.id(),
                booking.startTime(), providers.findDoctorDisplayName(command.doctorProfileId()).orElse("")));
        return created;
    }

    private UUID resolvePatient(CreateAppointmentCommand command) {
        if (command.actor() == CreateAppointmentCommand.Actor.RECEPTIONIST) {
            if (command.patientProfileId() == null) throw new AppointmentBookingException("VALIDATION_FAILED");
            return command.patientProfileId();
        }
        UUID profileId = command.patientProfileId() == null
                ? currentPatientProfile.findPatientProfile(command.actorAccountId())
                        .orElseThrow(() -> new AppointmentBookingException("PATIENT_PROFILE_NOT_FOUND"))
                : command.patientProfileId();
        try {
            return patientAuthorization.authorize(command.actorAccountId(), profileId).patientProfileId();
        } catch (PatientAuthorizationDeniedException exception) {
            throw new AppointmentBookingException("PATIENT_PROFILE_NOT_FOUND", exception);
        }
    }

    private int wholeMinutes(Duration duration, boolean allowZero) {
        if (duration == null || duration.isNegative() || (!allowZero && duration.isZero())
                || duration.getNano() != 0 || duration.getSeconds() % 60 != 0) {
            throw new AppointmentBookingException("SERVICE_NOT_BOOKABLE");
        }
        try {
            int minutes = Math.toIntExact(duration.toMinutes());
            return minutes;
        } catch (ArithmeticException exception) {
            throw new AppointmentBookingException("SERVICE_NOT_BOOKABLE", exception);
        }
    }

    private void validate(CreateAppointmentCommand command) {
        if (command == null || command.actorAccountId() == null || command.actor() == null
                || command.serviceId() == null || command.doctorProfileId() == null || command.startTime() == null
                || command.purpose() == null || command.purpose().isBlank() || command.purpose().trim().length() > 1000
                || command.correlationId() == null || command.correlationId().isBlank()
                || command.correlationId().length() > 128) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
    }
}
