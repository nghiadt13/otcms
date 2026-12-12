package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestDraft;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestStatus;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestType;
import fu.fa26.sep490.g58.otcms_be.adminrequest.model.AdminRequestView;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.ShiftUnavailabilityDtos;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.StaffUnavailabilityServiceImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class StaffUnavailabilityServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
    private final AdminRequestService requests = mock(AdminRequestService.class);
    private final StaffProfileRepository profiles = mock(StaffProfileRepository.class);
    private final StaffAccountDirectory accounts = mock(StaffAccountDirectory.class);
    private final StaffShiftAdminRepository shifts = mock(StaffShiftAdminRepository.class);
    private final AppointmentMutationImpactService appointments = mock(AppointmentMutationImpactService.class);
    private final VisitMutationImpactService visits = mock(VisitMutationImpactService.class);
    private final CoordinationGuardService coordination = mock(CoordinationGuardService.class);
    private final AuditLogWriter audit = mock(AuditLogWriter.class);
    private final NotificationPublisher notifications = mock(NotificationPublisher.class);
    private final StaffUnavailabilityServiceImpl service = new StaffUnavailabilityServiceImpl(requests, profiles,
            accounts, shifts, appointments, visits, coordination, audit, notifications,
            Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void bindsRequestToAuthenticatedStaffProfileAndAcquiresBookingGuard() {
        UUID profileId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        var row = mock(StaffShiftAdminRepository.StaffOptionRow.class);
        when(row.getId()).thenReturn(profileId);
        when(row.getAccountType()).thenReturn("RECEPTIONIST");
        when(shifts.findActiveStaffOption(accountId)).thenReturn(Optional.of(row));
        when(profiles.findById(profileId)).thenReturn(Optional.of(new StaffProfileJpaEntity(
                profileId, accountId, "Le Tan", "staff@example.test")));
        Instant start = NOW.plusSeconds(3600);
        AdminRequestView created = view(UUID.randomUUID(), profileId, accountId, start, start.plusSeconds(3600));
        when(requests.create(any(AdminRequestDraft.class))).thenReturn(created);

        var result = service.create(new AuthenticatedAccount(accountId, AccountRole.RECEPTIONIST, UUID.randomUUID()),
                new ShiftUnavailabilityDtos.CreateRequest(start, start.plusSeconds(3600), "Bận việc cá nhân"));

        assertEquals(profileId.toString(), result.staffProfileId());
        assertEquals("Le Tan", result.staffName());
        assertEquals("PENDING", result.status());
        verify(coordination).acquire();
        verify(requests).create(any(AdminRequestDraft.class));
    }

    @Test
    void refusesApprovalWhileACheckedInAppointmentOverlapsTheRequestedInterval() {
        UUID profileId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        Instant start = NOW.plusSeconds(3600);
        AdminRequestView pending = view(requestId, profileId, accountId, start, start.plusSeconds(3600));
        StaffProfileJpaEntity doctor = new StaffProfileJpaEntity(profileId, accountId, "Doctor", "doctor@example.test");
        doctor.becomeDoctor("", "", "", "", false);
        when(requests.findShiftRequest(requestId)).thenReturn(Optional.of(pending));
        when(profiles.findById(profileId)).thenReturn(Optional.of(doctor));
        when(shifts.findStaffShiftsOverlapping(profileId, start, start.plusSeconds(3600))).thenReturn(List.of());
        when(appointments.findProtectedBookingIntervals(profileId, start, start.plusSeconds(3600))).thenReturn(List.of(
                new AppointmentMutationImpactService.OccupiedBookingInterval(UUID.randomUUID(), start,
                        start.plusSeconds(1800), "CHECKED_IN")));
        when(visits.countActiveCareOverlapping(profileId, start, start.plusSeconds(3600))).thenReturn(0L);

        StaffProfileException failure = assertThrows(StaffProfileException.class,
                () -> service.decideForAdmin(new AuthenticatedAccount(UUID.randomUUID(), AccountRole.ADMIN,
                                UUID.randomUUID()), requestId, "APPROVE",
                        new ShiftUnavailabilityDtos.DecisionRequest(0, null)));

        assertEquals("STAFF_UNAVAILABILITY_IMPACT_CONFLICT", failure.getMessage());
        verify(coordination).acquire();
        verify(requests, never()).resolve(any(), anyLong(), any(), any(), any(), any());
        verify(appointments, never()).markImpactedByUnavailability(any(), any(), any());
    }

    private static AdminRequestView view(UUID id, UUID profileId, UUID accountId, Instant start, Instant end) {
        return new AdminRequestView(id, AdminRequestType.SHIFT_UNAVAILABILITY, accountId,
                AdminRequestStatus.PENDING, "Bận việc cá nhân", null, profileId, start, end,
                NOW, null, null, null, 0);
    }
}
