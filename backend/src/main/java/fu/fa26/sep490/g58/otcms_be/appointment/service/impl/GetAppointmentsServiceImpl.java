package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;
import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory.ProfileRecord;
import fu.fa26.sep490.g58.otcms_be.appointment.model.Row;
import fu.fa26.sep490.g58.otcms_be.appointment.model.Filter;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentQueryException;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentSearchFilter;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentSearchPage;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentSummary;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentQueryRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.model.Scope;
import fu.fa26.sep490.g58.otcms_be.appointment.model.ScopeType;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAppointmentsService;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientProfileAccessService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ClinicServiceBookingQueryService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ClinicServiceBookingQueryService.ServiceLabel;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffAvailabilityProviderQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffDirectoryQueryService;
import fu.fa26.sep490.g58.otcms_be.auth.service.DoctorAccountAccessService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class GetAppointmentsServiceImpl implements GetAppointmentsService {
    private final AppointmentQueryRepository queries;
    private final PatientProfileDirectory patients;
    private final PatientProfileAccessService patientAccess;
    private final StaffDirectoryQueryService staff;
    private final DoctorAccountAccessService doctorAccess;
    private final StaffAvailabilityProviderQueryService doctors;
    private final ClinicServiceBookingQueryService services;
    private final Clock clock;

    public GetAppointmentsServiceImpl(AppointmentQueryRepository queries, PatientProfileDirectory patients,
            PatientProfileAccessService patientAccess, StaffDirectoryQueryService staff,
            DoctorAccountAccessService doctorAccess, StaffAvailabilityProviderQueryService doctors,
            ClinicServiceBookingQueryService services, Clock clock) {
        this.queries = queries; this.patients = patients; this.patientAccess = patientAccess;
        this.staff = staff; this.doctorAccess = doctorAccess; this.doctors = doctors; this.services = services;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AppointmentSearchPage list(UUID accountId, AccountRole role, AppointmentSearchFilter filter, int page, int size) {
        Scope scope = resolve(accountId, role);
        if (scope == null) return new AppointmentSearchPage(java.util.List.of(), page, size, 0, 0);
        List<UUID> matchingPatientIds = null;
        String codePrefix = null;
        if (filter.keyword() != null && !filter.keyword().isBlank()) {
            String trimmed = filter.keyword().trim();
            matchingPatientIds = patients
                    .search(trimmed, null, org.springframework.data.domain.PageRequest.of(0, 200))
                    .stream()
                    .map(ProfileRecord::id)
                    .toList();
            String candidateCode = trimmed.toUpperCase(java.util.Locale.ROOT).startsWith("AP-")
                    ? trimmed.substring(3).trim()
                    : trimmed;
            if (!candidateCode.isEmpty() && candidateCode.matches("[0-9a-fA-F-]+")) {
                codePrefix = candidateCode.toLowerCase(java.util.Locale.ROOT);
            }
            if (matchingPatientIds.isEmpty() && codePrefix == null) {
                return new AppointmentSearchPage(java.util.List.of(), page, size, 0, 0);
            }
        }
        var result = queries.find(scope, new Filter(filter.fromInclusive(), filter.toExclusive(),
                filter.status(), filter.doctorId(), filter.patientProfileId(), filter.patientWindow(),
                filter.evaluatedAt(), matchingPatientIds, codePrefix), page, size);
        return new AppointmentSearchPage(summaries(result.items()),
                result.page(), result.size(), result.totalElements(), result.totalPages());
    }

    @Override
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public AppointmentSummary detail(UUID accountId, AccountRole role, UUID id) {
        Scope scope = resolve(accountId, role);
        if (scope == null) throw new AppointmentQueryException("APPOINTMENT_NOT_FOUND");
        var row = queries.findScoped(scope, id).orElseThrow(() -> new AppointmentQueryException("APPOINTMENT_NOT_FOUND"));
        return summaries(List.of(row)).getFirst();
    }

    /** Adds the Doctor name and Service name/price; each distinct Doctor or Service is looked up once. */
    private List<AppointmentSummary> summaries(List<Row> rows) {
        Map<UUID, Optional<String>> doctorNames = new HashMap<>();
        Map<UUID, Optional<ServiceLabel>> serviceLabels = new HashMap<>();
        Map<UUID, Optional<ProfileRecord>> patientProfiles = new HashMap<>();
        return rows.stream().map(row -> summary(row,
                doctorNames.computeIfAbsent(row.doctorId(), doctors::findDoctorDisplayName).orElse(null),
                serviceLabels.computeIfAbsent(row.serviceId(), services::findServiceLabel).orElse(null),
                patientProfiles.computeIfAbsent(row.patientProfileId(), patients::findProfile).orElse(null))).toList();
    }

    private static AppointmentSummary summary(Row row, String doctorDisplayName, ServiceLabel service,
            ProfileRecord patient) {
        return new AppointmentSummary(row.id(), row.patientProfileId(), row.serviceId(), row.doctorId(), row.status(),
                row.bookingSource(), row.purpose(), row.startTime(), row.endTime(), row.durationMinutes(),
                row.bufferMinutes(), row.occupiedUntil(), row.visitId(), row.sourceVisitId(), row.createdAt(), row.updatedAt(),
                doctorDisplayName, service == null ? null : service.name(), service == null ? null : service.price(),
                patient == null ? null : patient.fullName(), row.paymentDeadline(),
                patient == null ? null : patient.patientCode());
    }

    private Scope resolve(UUID accountId, AccountRole role) {
        return switch (role) {
            case RECEPTIONIST -> new Scope(ScopeType.CLINIC, null);
            case PATIENT -> {
                // Hồ sơ bản thân cùng người thân đã xác nhận; rỗng (tài khoản khóa, chưa có hồ sơ) thì không xem được gì.
                var ids = patientAccess.accessibleProfileIds(accountId);
                yield ids.isEmpty() ? null : Scope.patient(ids);
            }
            case DOCTOR -> {
                if (!doctorAccess.isActiveDoctorAccount(accountId)) throw new AppointmentQueryException("ACCESS_DENIED");
                Instant now = clock.instant();
                var profile = staff.findDoctorByAccount(accountId, now, now.plusSeconds(1));
                yield profile == null ? null : new Scope(ScopeType.DOCTOR, profile.doctorProfileId());
            }
            default -> throw new AppointmentQueryException("ACCESS_DENIED");
        };
    }
}
