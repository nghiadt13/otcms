package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.model.AppointmentChange;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentAvailabilityException;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentChangeRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentAvailabilityQuery;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentAvailabilitySlot;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentRescheduleCountQueryService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAppointmentChangeAvailabilityService;

import fu.fa26.sep490.g58.otcms_be.appointment.model.AvailableSlot;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotServiceContext;
import fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalVisitOrderQueryService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientProfileService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ServiceDoctorAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class GetAppointmentChangeAvailabilityServiceImpl implements GetAppointmentChangeAvailabilityService {
    private static final long MAX_RESCHEDULE_HORIZON_DAYS = 7;

    private final AppointmentChangeRepository appointments;
    private final AuthorizePatientProfileService patientAuthorization;
    private final ServiceDoctorAssignmentQueryService assignments;
    private final StaffAvailabilityProviderQueryService providers;
    private final GenerateAvailableSlotsService slotEngine;
    private final AppointmentBookingProperties properties;
    private final Clock clock;
    private final AppointmentInvoicePaidStatusQueryService invoicePaidStatus;
    private final AppointmentRescheduleCountQueryService rescheduleCounts;
    private final ClinicalVisitOrderQueryService clinicalOrders;

    public GetAppointmentChangeAvailabilityServiceImpl(AppointmentChangeRepository appointments,
            AuthorizePatientProfileService patientAuthorization,
            ServiceDoctorAssignmentQueryService assignments, StaffAvailabilityProviderQueryService providers,
            GenerateAvailableSlotsService slotEngine, AppointmentBookingProperties properties, Clock clock,
            AppointmentInvoicePaidStatusQueryService invoicePaidStatus,
            AppointmentRescheduleCountQueryService rescheduleCounts) {
        this(appointments, patientAuthorization, assignments, providers, slotEngine, properties, clock,
                invoicePaidStatus, rescheduleCounts, ignored -> List.of());
    }

    @Autowired
    public GetAppointmentChangeAvailabilityServiceImpl(AppointmentChangeRepository appointments,
            AuthorizePatientProfileService patientAuthorization,
            ServiceDoctorAssignmentQueryService assignments, StaffAvailabilityProviderQueryService providers,
            GenerateAvailableSlotsService slotEngine, AppointmentBookingProperties properties, Clock clock,
            AppointmentInvoicePaidStatusQueryService invoicePaidStatus,
            AppointmentRescheduleCountQueryService rescheduleCounts,
            ClinicalVisitOrderQueryService clinicalOrders) {
        this.appointments = appointments;
        this.patientAuthorization = patientAuthorization;
        this.assignments = assignments;
        this.providers = providers;
        this.slotEngine = slotEngine;
        this.properties = properties;
        this.clock = clock;
        this.invoicePaidStatus = invoicePaidStatus;
        this.rescheduleCounts = rescheduleCounts;
        this.clinicalOrders = clinicalOrders;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AppointmentAvailabilitySlot> findRescheduleSlots(UUID appointmentId, UUID accountId,
            AppointmentAvailabilityQuery.Audience actor, LocalDate fromDate, LocalDate toDate) {
        var appointment = findContext(appointmentId);
        if (actor == AppointmentAvailabilityQuery.Audience.PUBLIC) {
            try {
                patientAuthorization.authorize(accountId, appointment.patientProfileId());
            } catch (fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException denied) {
                throw new AppointmentAvailabilityException("APPOINTMENT_NOT_FOUND");
            }
        } else if (actor != AppointmentAvailabilityQuery.Audience.STAFF) {
            throw new AppointmentAvailabilityException("ACCESS_DENIED");
        }
        requireReschedulable(appointment, actor);
        Instant now = Instant.now(clock);
        // Same exemption as RescheduleAppointmentServiceImpl: a patient whose doctor became unavailable may move
        // the appointment without the paid / reschedule-count / deadline rules, so the slots must be offered too.
        boolean impactedByUnavailability = actor == AppointmentAvailabilityQuery.Audience.PUBLIC
                && appointments.hasUnavailabilityImpact(appointmentId);
        if (actor == AppointmentAvailabilityQuery.Audience.PUBLIC && !impactedByUnavailability) {
            if (rescheduleCounts.countPatientReschedules(appointmentId)
                    >= AppointmentRescheduleCountQueryService.MAX_PATIENT_RESCHEDULES) {
                throw new AppointmentAvailabilityException("APPOINTMENT_NOT_CHANGEABLE");
            }
            if (appointment.startTime().isBefore(now.plus(properties.patientChangeDeadlineMinutes(), ChronoUnit.MINUTES))) {
                throw new AppointmentAvailabilityException("APPOINTMENT_CHANGE_TOO_LATE");
            }
        }
        validateWindow(fromDate, toDate, MAX_RESCHEDULE_HORIZON_DAYS);
        LocalDate appointmentDate = LocalDate.ofInstant(appointment.startTime(), properties.clinicTimeZone());
        LocalDate weekStart = appointmentDate.with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        LocalDate weekEnd = appointmentDate.with(java.time.temporal.TemporalAdjusters.nextOrSame(java.time.DayOfWeek.SUNDAY));
        if (actor == AppointmentAvailabilityQuery.Audience.PUBLIC && !impactedByUnavailability
                && (toDate.isBefore(weekStart) || fromDate.isAfter(weekEnd))) {
            return List.of();
        }
        Set<UUID> assigned = Set.copyOf(assignments.findActiveDoctorProfileIds(appointment.serviceId()));
        Set<UUID> eligible = providers.findAcceptingDoctorsInActiveDirectory().stream()
                .map(StaffAvailabilityProviderQueryService.AvailabilityProvider::doctorProfileId)
                .filter(assigned::contains).collect(Collectors.toSet());
        if (eligible.isEmpty()) return List.of();
        return generate(appointment, eligible, fromDate, toDate).stream()
                .filter(slot -> actor == AppointmentAvailabilityQuery.Audience.PUBLIC
                        ? slot.startTime().isAfter(now)
                        : !slot.startTime().isBefore(now))
                .filter(slot -> actor != AppointmentAvailabilityQuery.Audience.PUBLIC || impactedByUnavailability
                        || (!LocalDate.ofInstant(slot.startTime(), properties.clinicTimeZone()).isBefore(weekStart)
                                && !LocalDate.ofInstant(slot.startTime(), properties.clinicTimeZone()).isAfter(weekEnd)))
                .filter(slot -> actor != AppointmentAvailabilityQuery.Audience.PUBLIC
                        || !(slot.doctorId().equals(appointment.doctorProfileId())
                                && slot.startTime().equals(appointment.startTime())))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AppointmentAvailabilitySlot> findReassignmentSlots(UUID appointmentId, LocalDate fromDate,
            LocalDate toDate) {
        var appointment = findContext(appointmentId);
        requireConfirmed(appointment);
        if (appointment.startTime().isBefore(Instant.now(clock))) {
            throw new AppointmentAvailabilityException("BOOKING_TIME_IN_PAST");
        }
        validateWindow(fromDate, toDate);
        Set<UUID> assigned = Set.copyOf(assignments.findActiveDoctorProfileIds(appointment.serviceId()));
        Set<UUID> replacementDoctors = providers.findAcceptingDoctorsInActiveDirectory().stream()
                .map(StaffAvailabilityProviderQueryService.AvailabilityProvider::doctorProfileId)
                .filter(id -> !id.equals(appointment.doctorProfileId()) && assigned.contains(id))
                .collect(Collectors.toSet());
        if (replacementDoctors.isEmpty()) return List.of();
        return generate(appointment, replacementDoctors, fromDate, toDate).stream()
                .filter(slot -> slot.startTime().equals(appointment.startTime())).toList();
    }

    private AppointmentChange findContext(UUID appointmentId) {
        if (appointmentId == null) throw new AppointmentAvailabilityException("VALIDATION_FAILED");
        return appointments.findChangeContext(appointmentId)
                .orElseThrow(() -> new AppointmentAvailabilityException("APPOINTMENT_NOT_FOUND"));
    }

    private void requireConfirmed(AppointmentChange appointment) {
        if (!"CONFIRMED".equals(appointment.status())) {
            throw new AppointmentAvailabilityException("APPOINTMENT_NOT_CHANGEABLE");
        }
    }

    private void requireReschedulable(AppointmentChange appointment, AppointmentAvailabilityQuery.Audience actor) {
        String status = appointment.status();
        if ("CONFIRMED".equals(status)) return;
        if (actor != AppointmentAvailabilityQuery.Audience.STAFF) {
            throw new AppointmentAvailabilityException("APPOINTMENT_NOT_CHANGEABLE");
        }
        if ("NO_SHOW".equals(status)) {
            boolean paid = Boolean.TRUE.equals(
                    invoicePaidStatus.paidStatus(List.of(appointment.id())).get(appointment.id()));
            if (paid) return;
            throw new AppointmentAvailabilityException("APPOINTMENT_NOT_CHANGEABLE");
        }
        if ("CHECKED_IN".equals(status) || "IN_PROGRESS".equals(status)) {
            if (appointment.visitId() == null || clinicalOrders.findByVisit(appointment.visitId()).isEmpty()) {
                return;
            }
            throw new AppointmentAvailabilityException("APPOINTMENT_NOT_CHANGEABLE");
        }
        throw new AppointmentAvailabilityException("APPOINTMENT_NOT_CHANGEABLE");
    }

    private List<AppointmentAvailabilitySlot> generate(AppointmentChange appointment,
            Set<UUID> doctors, LocalDate from, LocalDate to) {
        List<AvailableSlot> slots = slotEngine.generate(new SlotAvailabilityRequest(doctors, from, to,
                SlotServiceContext.snapshot(appointment.serviceId(), appointment.durationMinutes(),
                        appointment.bufferMinutes(), appointment.id(), appointment.patientProfileId())));
        var names = providers.findAcceptingDoctorsInActiveDirectory().stream()
                .collect(Collectors.toMap(StaffAvailabilityProviderQueryService.AvailabilityProvider::doctorProfileId,
                        StaffAvailabilityProviderQueryService.AvailabilityProvider::displayName, (a, b) -> a));
        String currentDoctorName = names.get(appointment.doctorProfileId());
        if (currentDoctorName == null && doctors.contains(appointment.doctorProfileId())) {
            currentDoctorName = providers.findDoctorDisplayName(appointment.doctorProfileId())
                    .orElseThrow(() -> new AppointmentAvailabilityException("APPOINTMENT_NOT_FOUND"));
        }
        String fallbackName = currentDoctorName;
        return slots.stream().filter(slot -> doctors.contains(slot.doctorProfileId()))
                .map(slot -> new AppointmentAvailabilitySlot(appointment.serviceId(), slot.doctorProfileId(),
                        names.getOrDefault(slot.doctorProfileId(), fallbackName),
                        slot.startTime(), slot.endTime(), slot.occupiedUntil(), slot.shiftId(),
                        slot.shiftStartsAt(), slot.shiftEndsAt()))
                .toList();
    }

    private void validateWindow(LocalDate from, LocalDate to) {
        validateWindow(from, to, properties.maxHorizonDays());
    }

    private void validateWindow(LocalDate from, LocalDate to, long maxDays) {
        long horizon = Math.min(maxDays, properties.maxHorizonDays());
        if (from == null || to == null || from.isAfter(to)
                || ChronoUnit.DAYS.between(from, to) + 1 > horizon + 1) {
            throw new AppointmentAvailabilityException("VALIDATION_FAILED");
        }
        LocalDate today = LocalDate.now(clock.withZone(properties.clinicTimeZone()));
        if (from.isBefore(today) || to.isAfter(today.plusDays(horizon))) {
            throw new AppointmentAvailabilityException("BOOKING_WINDOW_VIOLATION");
        }
    }
}
