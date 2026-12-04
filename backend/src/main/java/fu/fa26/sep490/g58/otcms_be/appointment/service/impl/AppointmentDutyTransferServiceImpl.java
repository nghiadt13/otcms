package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingException;
import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentAuditEntries;
import fu.fa26.sep490.g58.otcms_be.appointment.mapper.AppointmentRowMapper;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentOccupancyRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentReassignmentRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentDutyTransferService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AppointmentDutyTransferServiceImpl implements AppointmentDutyTransferService {
    private final AppointmentReassignmentRepository appointments;
    private final AppointmentOccupancyRepository occupancy;
    private final AuditLogWriter audit;
    private final NotificationPublisher notifications;
    private final StaffAvailabilityProviderQueryService providers;
    private final Clock clock;

    public AppointmentDutyTransferServiceImpl(AppointmentReassignmentRepository appointments,
            AppointmentOccupancyRepository occupancy, AuditLogWriter audit, NotificationPublisher notifications,
            StaffAvailabilityProviderQueryService providers, Clock clock) {
        this.appointments = appointments;
        this.occupancy = occupancy;
        this.audit = audit;
        this.notifications = notifications;
        this.providers = providers;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Candidate> findCandidates(UUID sourceDoctorId, Instant from, Instant to) {
        requireInterval(sourceDoctorId, from, to);
        return appointments.findDutyTransferCandidates(sourceDoctorId, from, to, clock.instant()).stream()
                .map(row -> new Candidate(AppointmentRowMapper.uuid(row[0]), AppointmentRowMapper.uuid(row[1]),
                        AppointmentRowMapper.uuid(row[2]), AppointmentRowMapper.uuid(row[3]),
                        AppointmentRowMapper.instant(row[4]), AppointmentRowMapper.instant(row[5]),
                        AppointmentRowMapper.instant(row[6]), (String) row[7],
                        AppointmentRowMapper.integer(row[8]), AppointmentRowMapper.integer(row[9])))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public boolean hasDoctorConflict(UUID targetDoctorId, Instant from, Instant to, UUID excludedAppointmentId) {
        requireInterval(targetDoctorId, from, to);
        return !occupancy.findOccupiedIntervals(List.of(targetDoctorId), from, to, excludedAppointmentId,
                clock.instant()).isEmpty();
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void reassign(UUID appointmentId, UUID sourceDoctorId, UUID targetDoctorId, UUID actorId,
            String correlationId) {
        if (appointmentId == null || sourceDoctorId == null || targetDoctorId == null || actorId == null
                || sourceDoctorId.equals(targetDoctorId) || correlationId == null || correlationId.isBlank()) {
            throw new AppointmentBookingException("VALIDATION_FAILED");
        }
        var current = appointments.findForUpdate(appointmentId)
                .orElseThrow(() -> new AppointmentBookingException("APPOINTMENT_NOT_FOUND"));
        if (!sourceDoctorId.equals(current.doctorProfileId())
                || !("CONFIRMED".equals(current.status()) || "CHECKED_IN".equals(current.status()))) {
            throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
        }
        Instant now = clock.instant();
        if (appointments.updateDoctorForDutyTransfer(appointmentId, sourceDoctorId, targetDoctorId,
                Timestamp.from(now)) != 1) throw new AppointmentBookingException("APPOINTMENT_NOT_CHANGEABLE");
        String reason = "Điều phối do chuyển khung trực bác sĩ";
        AppointmentAuditEntries.record(audit, AppointmentAuditEntries.changed(current.id(), actorId,
                appointments.findAccountType(actorId), "DOCTOR_REASSIGNED", current.status(), current.status(),
                sourceDoctorId, targetDoctorId, current.startTime(), current.startTime(), current.endTime(),
                current.endTime(), current.visitId(), current.sourceVisitId(), reason, null, now), correlationId);
        notifications.publishToPatient(current.patientProfileId(), NotificationMessages.appointmentDoctorChanged(
                current.id(), current.startTime(), providers.findDoctorDisplayName(targetDoctorId).orElse("")));
    }

    private static void requireInterval(UUID doctorId, Instant from, Instant to) {
        if (doctorId == null || from == null || to == null || !from.isBefore(to)) {
            throw new IllegalArgumentException("Doctor and positive interval are required");
        }
    }
}
