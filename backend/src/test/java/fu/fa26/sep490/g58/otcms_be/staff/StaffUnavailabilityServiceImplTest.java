package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.adminrequest.exception.AdminRequestOperationException;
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
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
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
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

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

    @Test
    void listMineReturnsPaginatedRequestsAndStatusCounts() {
        UUID profileId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        var row = mock(StaffShiftAdminRepository.StaffOptionRow.class);
        when(row.getId()).thenReturn(profileId);
        when(row.getAccountType()).thenReturn("DOCTOR");
        when(shifts.findActiveStaffOption(accountId)).thenReturn(Optional.of(row));
        StaffProfileJpaEntity doctor = new StaffProfileJpaEntity(profileId, accountId, "Dr. An", "an@example.test");
        doctor.becomeDoctor("", "", "", "", false);
        when(profiles.findById(profileId)).thenReturn(Optional.of(doctor));

        Instant start = NOW.plusSeconds(3600);
        AdminRequestView first = view(UUID.randomUUID(), profileId, accountId, start, start.plusSeconds(3600));
        AdminRequestView second = view(UUID.randomUUID(), profileId, accountId, start.plusSeconds(7200),
                start.plusSeconds(10800));
        Pageable pageable = PageRequest.of(0, 2);
        when(requests.findShiftRequestsForStaff(profileId, AdminRequestStatus.PENDING, pageable))
                .thenReturn(new PageImpl<>(List.of(first, second), pageable, 5));
        when(requests.countShiftRequestsForStaff(profileId)).thenReturn(Map.of(
                AdminRequestStatus.PENDING, 2L,
                AdminRequestStatus.APPROVED, 1L,
                AdminRequestStatus.REJECTED, 1L,
                AdminRequestStatus.WITHDRAWN, 1L));

        var response = service.listMine(
                new AuthenticatedAccount(accountId, AccountRole.DOCTOR, UUID.randomUUID()), "PENDING", pageable);

        assertEquals(2, response.items().size());
        assertEquals(0, response.page());
        assertEquals(2, response.size());
        assertEquals(5L, response.totalItems());
        assertEquals(3, response.totalPages());
        assertEquals("Dr. An", response.items().get(0).staffName());
        assertEquals("DOCTOR", response.items().get(0).staffRole());
        assertEquals(new ShiftUnavailabilityDtos.StatusCounts(2L, 1L, 1L, 1L), response.counts());
    }

    @Test
    void withdrawOwnPendingRequestTransitionsToWithdrawn() {
        UUID profileId = UUID.randomUUID();
        UUID accountId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        var row = mock(StaffShiftAdminRepository.StaffOptionRow.class);
        when(row.getId()).thenReturn(profileId);
        when(row.getAccountType()).thenReturn("RECEPTIONIST");
        when(shifts.findActiveStaffOption(accountId)).thenReturn(Optional.of(row));
        when(profiles.findById(profileId)).thenReturn(Optional.of(
                new StaffProfileJpaEntity(profileId, accountId, "Le Tan", "staff@example.test")));

        Instant start = NOW.plusSeconds(3600);
        AdminRequestView pending = view(requestId, profileId, accountId, start, start.plusSeconds(3600));
        AdminRequestView withdrawn = new AdminRequestView(requestId, AdminRequestType.SHIFT_UNAVAILABILITY,
                accountId, AdminRequestStatus.WITHDRAWN, "Bận việc cá nhân", null, profileId, start,
                start.plusSeconds(3600), NOW, accountId, NOW, "Đổi kế hoạch", 1);
        when(requests.findShiftRequest(requestId)).thenReturn(Optional.of(pending));
        when(requests.resolve(requestId, 0L, AdminRequestStatus.WITHDRAWN, accountId, "Đổi kế hoạch", NOW))
                .thenReturn(withdrawn);

        var result = service.withdraw(
                new AuthenticatedAccount(accountId, AccountRole.RECEPTIONIST, UUID.randomUUID()),
                requestId, new ShiftUnavailabilityDtos.DecisionRequest(0, "Đổi kế hoạch"));

        assertEquals("WITHDRAWN", result.status());
        assertEquals("Đổi kế hoạch", result.resolutionNote());
        assertEquals(1L, result.version());
        verify(coordination).acquire();
        verify(audit).recordIfAbsent(any());
        verify(notifications).publishToRoleOnce(eq(AccountRole.ADMIN),
                argThat(msg -> NotificationMessages.SHIFT_UNAVAILABILITY_WITHDRAWN.equals(msg.type())),
                eq("admin-request:" + requestId + ":WITHDRAWN"));
        verify(notifications).publishToRoleOnce(eq(AccountRole.OWNER),
                argThat(msg -> NotificationMessages.SHIFT_UNAVAILABILITY_WITHDRAWN.equals(msg.type())),
                eq("admin-request:" + requestId + ":WITHDRAWN"));
    }

    @Test
    void withdrawRejectsAnotherStaffRequestOrNonPendingRequest() {
        UUID ownProfileId = UUID.randomUUID();
        UUID ownAccountId = UUID.randomUUID();
        UUID otherProfileId = UUID.randomUUID();
        UUID otherAccountId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        var row = mock(StaffShiftAdminRepository.StaffOptionRow.class);
        when(row.getId()).thenReturn(ownProfileId);
        when(row.getAccountType()).thenReturn("RECEPTIONIST");
        when(shifts.findActiveStaffOption(ownAccountId)).thenReturn(Optional.of(row));
        when(profiles.findById(ownProfileId)).thenReturn(Optional.of(
                new StaffProfileJpaEntity(ownProfileId, ownAccountId, "Le Tan", "staff@example.test")));

        Instant start = NOW.plusSeconds(3600);
        var actor = new AuthenticatedAccount(ownAccountId, AccountRole.RECEPTIONIST, UUID.randomUUID());

        when(requests.findShiftRequest(requestId)).thenReturn(Optional.of(
                view(requestId, otherProfileId, otherAccountId, start, start.plusSeconds(3600))));
        StaffProfileException forbidden = assertThrows(StaffProfileException.class,
                () -> service.withdraw(actor, requestId, new ShiftUnavailabilityDtos.DecisionRequest(0, null)));
        assertEquals("STAFF_UNAVAILABILITY_REQUEST_FORBIDDEN", forbidden.getMessage());
        verify(requests, never()).resolve(any(), anyLong(), any(), any(), any(), any());

        when(requests.findShiftRequest(requestId)).thenReturn(Optional.of(
                view(requestId, ownProfileId, ownAccountId, start, start.plusSeconds(3600))));
        when(requests.resolve(requestId, 0L, AdminRequestStatus.WITHDRAWN, ownAccountId, null, NOW))
                .thenThrow(new AdminRequestOperationException("REQUEST_STATE_CONFLICT"));
        StaffProfileException conflict = assertThrows(StaffProfileException.class,
                () -> service.withdraw(actor, requestId, new ShiftUnavailabilityDtos.DecisionRequest(0, null)));
        assertEquals("STAFF_UNAVAILABILITY_REQUEST_VERSION_CONFLICT", conflict.getMessage());
        verifyNoInteractions(audit, notifications);
    }

    @Test
    void decideForAdminApproveSucceedsWhenNoCheckedInOverlapExists() {
        UUID profileId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID staffAccountId = UUID.randomUUID();
        UUID adminAccountId = UUID.randomUUID();
        UUID impactedAppointmentId = UUID.randomUUID();
        Instant start = NOW.plusSeconds(3600);
        Instant end = start.plusSeconds(3600);

        AdminRequestView pending = view(requestId, profileId, staffAccountId, start, end);
        AdminRequestView approved = new AdminRequestView(requestId, AdminRequestType.SHIFT_UNAVAILABILITY,
                staffAccountId, AdminRequestStatus.APPROVED, "Bận việc cá nhân", null, profileId, start, end,
                NOW, adminAccountId, NOW, null, 1);
        StaffProfileJpaEntity doctor = new StaffProfileJpaEntity(profileId, staffAccountId, "Dr. Binh",
                "doctor@example.test");
        doctor.becomeDoctor("", "", "", "", false);

        when(requests.findShiftRequest(requestId)).thenReturn(Optional.of(pending));
        when(profiles.findById(profileId)).thenReturn(Optional.of(doctor));
        when(shifts.findStaffShiftsOverlapping(profileId, start, end)).thenReturn(List.of());
        when(appointments.findProtectedBookingIntervals(profileId, start, end)).thenReturn(List.of(
                new AppointmentMutationImpactService.OccupiedBookingInterval(impactedAppointmentId, start,
                        start.plusSeconds(1800), "CONFIRMED")));
        when(visits.countActiveCareOverlapping(profileId, start, end)).thenReturn(0L);
        when(requests.resolve(requestId, 0L, AdminRequestStatus.APPROVED, adminAccountId, null, NOW))
                .thenReturn(approved);

        var result = service.decideForAdmin(
                new AuthenticatedAccount(adminAccountId, AccountRole.ADMIN, UUID.randomUUID()),
                requestId, "APPROVE", new ShiftUnavailabilityDtos.DecisionRequest(0, null));

        assertEquals("APPROVED", result.status());
        assertEquals(1L, result.version());
        verify(coordination).acquire();
        verify(appointments).markImpactedByUnavailability(List.of(impactedAppointmentId), requestId, "Dr. Binh");
        verify(audit).recordIfAbsent(any());
        verify(notifications).publishOnce(eq(staffAccountId),
                argThat(msg -> NotificationMessages.SHIFT_UNAVAILABILITY_APPROVED.equals(msg.type())),
                eq("admin-request:" + requestId + ":APPROVED"));
    }

    @Test
    void decideForAdminRejectTransitionsToRejectedWithReasonAndNotifiesStaff() {
        UUID profileId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID staffAccountId = UUID.randomUUID();
        UUID adminAccountId = UUID.randomUUID();
        Instant start = NOW.plusSeconds(3600);
        Instant end = start.plusSeconds(3600);

        AdminRequestView pending = view(requestId, profileId, staffAccountId, start, end);
        AdminRequestView rejected = new AdminRequestView(requestId, AdminRequestType.SHIFT_UNAVAILABILITY,
                staffAccountId, AdminRequestStatus.REJECTED, "Bận việc cá nhân", null, profileId, start, end,
                NOW, adminAccountId, NOW, "Thiếu nhân sự trực", 1);
        StaffProfileJpaEntity doctor = new StaffProfileJpaEntity(profileId, staffAccountId, "Dr. Binh",
                "doctor@example.test");
        doctor.becomeDoctor("", "", "", "", false);

        when(requests.findShiftRequest(requestId)).thenReturn(Optional.of(pending));
        when(requests.resolve(requestId, 0L, AdminRequestStatus.REJECTED, adminAccountId, "Thiếu nhân sự trực", NOW))
                .thenReturn(rejected);
        when(profiles.findById(profileId)).thenReturn(Optional.of(doctor));

        var result = service.decideForAdmin(
                new AuthenticatedAccount(adminAccountId, AccountRole.ADMIN, UUID.randomUUID()),
                requestId, "REJECT", new ShiftUnavailabilityDtos.DecisionRequest(0, "Thiếu nhân sự trực"));

        assertEquals("REJECTED", result.status());
        assertEquals("Thiếu nhân sự trực", result.resolutionNote());
        assertEquals(1L, result.version());
        verify(coordination).acquire();
        verify(appointments, never()).markImpactedByUnavailability(any(), any(), any());
        verify(audit).recordIfAbsent(any());
        verify(notifications).publishOnce(eq(staffAccountId),
                argThat(msg -> NotificationMessages.SHIFT_UNAVAILABILITY_REJECTED.equals(msg.type())),
                eq("admin-request:" + requestId + ":REJECTED"));
    }

    @Test
    void createRejectsInvalidTimeRangeOrBlankReason() {
        var actor = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.DOCTOR, UUID.randomUUID());
        Instant start = NOW.plusSeconds(3600);

        StaffProfileException equalRange = assertThrows(StaffProfileException.class,
                () -> service.create(actor, new ShiftUnavailabilityDtos.CreateRequest(start, start, "Lý do")));
        assertEquals("STAFF_UNAVAILABILITY_REQUEST_INVALID", equalRange.getMessage());

        StaffProfileException reversedRange = assertThrows(StaffProfileException.class,
                () -> service.create(actor,
                        new ShiftUnavailabilityDtos.CreateRequest(start, start.minusSeconds(60), "Lý do")));
        assertEquals("STAFF_UNAVAILABILITY_REQUEST_INVALID", reversedRange.getMessage());

        StaffProfileException blankReason = assertThrows(StaffProfileException.class,
                () -> service.create(actor,
                        new ShiftUnavailabilityDtos.CreateRequest(start, start.plusSeconds(3600), "   ")));
        assertEquals("STAFF_UNAVAILABILITY_REQUEST_INVALID", blankReason.getMessage());

        assertNull(equalRange.getCause());
        verifyNoInteractions(coordination, requests, audit, notifications);
    }

    @Test
    void decideForAdminRejectsNonAdminOrOwnerRolesWithAccessDenied() {
        UUID requestId = UUID.randomUUID();
        var doctor = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.DOCTOR, UUID.randomUUID());
        var receptionist = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.RECEPTIONIST, UUID.randomUUID());

        StaffProfileException doctorDenied = assertThrows(StaffProfileException.class,
                () -> service.decideForAdmin(doctor, requestId, "APPROVE",
                        new ShiftUnavailabilityDtos.DecisionRequest(0, null)));
        assertEquals("ACCESS_DENIED", doctorDenied.getMessage());

        StaffProfileException receptionistDenied = assertThrows(StaffProfileException.class,
                () -> service.decideForAdmin(receptionist, requestId, "REJECT",
                        new ShiftUnavailabilityDtos.DecisionRequest(0, "Thiếu người")));
        assertEquals("ACCESS_DENIED", receptionistDenied.getMessage());

        verifyNoInteractions(coordination, requests, audit, notifications);
    }

    @Test
    void createRejectsAccountWithoutActiveStaffProfile() {
        UUID accountId = UUID.randomUUID();
        var actor = new AuthenticatedAccount(accountId, AccountRole.DOCTOR, UUID.randomUUID());
        Instant start = NOW.plusSeconds(3600);
        when(shifts.findActiveStaffOption(accountId)).thenReturn(Optional.empty());

        StaffProfileException failure = assertThrows(StaffProfileException.class,
                () -> service.create(actor,
                        new ShiftUnavailabilityDtos.CreateRequest(start, start.plusSeconds(3600), "Bận việc cá nhân")));

        assertEquals("STAFF_PROFILE_NOT_FOUND", failure.getMessage());
        verify(coordination).acquire();
        verifyNoInteractions(requests, audit, notifications);
    }

    private static AdminRequestView view(UUID id, UUID profileId, UUID accountId, Instant start, Instant end) {
        return new AdminRequestView(id, AdminRequestType.SHIFT_UNAVAILABILITY, accountId,
                AdminRequestStatus.PENDING, "Bận việc cá nhân", null, profileId, start, end,
                NOW, null, null, null, 0);
    }
}
