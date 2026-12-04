package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.adminrequest.service.AdminRequestService;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffRoomAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.StaffRoomAssignmentQueryServiceImpl;
import fu.fa26.sep490.g58.otcms_be.staff.integration.diagnostic.StaffDiagnosticRoomStatusAdapter;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

class StaffRoomAssignmentQueryServiceTest {
    final UUID actor = UUID.randomUUID(), room = UUID.randomUUID();
    final Instant at = Instant.parse("2026-11-05T05:00:00Z");
    final StaffAccountDirectory accounts = mock(StaffAccountDirectory.class);
    final StaffRoomAssignmentRepository assignments = mock(StaffRoomAssignmentRepository.class);
    final DoctorWorkShiftRepository workShifts = mock(DoctorWorkShiftRepository.class);
    final AdminRequestService requests = mock(AdminRequestService.class);
    final StaffRoomAssignmentQueryServiceImpl query = new StaffRoomAssignmentQueryServiceImpl(accounts, assignments,
            workShifts, requests);
    @Test void labTechnicianRequiresActiveAssignmentInTheSpecifiedRoom() {
        active(AccountType.LAB_TECHNICIAN);
        UUID profileId = UUID.randomUUID();
        when(workShifts.findActiveStaffProfileIds(actor, room, at)).thenReturn(List.of(profileId));
        assertTrue(query.isLabTechnicianAssigned(actor, room, at));
        assertFalse(query.isLabTechnicianAssigned(actor, UUID.randomUUID(), at));
        when(requests.unavailableStaffProfileIdsAt(List.of(profileId), at)).thenReturn(Set.of(profileId));
        assertFalse(query.isLabTechnicianAssigned(actor, room, at));
    }

    @Test void pendingUnavailabilityStopsTechnicianRoomRouting() {
        UUID profileId = UUID.randomUUID();
        when(assignments.findCurrentAssignments(List.of(room), at)).thenReturn(List.of(
                new StaffRoomAssignmentRepository.Assignment(room, actor, profileId)));
        when(accounts.activeStaff(List.of(actor))).thenReturn(List.of(
                new StaffAccountDirectory.Entry(actor, "tech", "Tech", AccountType.LAB_TECHNICIAN)));
        when(requests.unavailableStaffProfileIdsAt(List.of(profileId), at)).thenReturn(Set.of(profileId));

        assertTrue(query.roomsWithActiveLabTechnician(List.of(room), at).isEmpty());
        verify(requests).unavailableStaffProfileIdsAt(List.of(profileId), at);
    }
    @ParameterizedTest @EnumSource(value = AccountType.class, names = "LAB_TECHNICIAN", mode = EnumSource.Mode.EXCLUDE)
    void nonLabRolesCannotUseLabScope(AccountType role) {
        active(role);
        assertFalse(query.isLabTechnicianAssigned(actor, room, at));
        verifyNoInteractions(workShifts);
    }
    @Test void labScopeRejectsMissingOrMismatchedAccountAndNullInputs() {
        assertFalse(query.isLabTechnicianAssigned(null, room, at));
        assertFalse(query.isLabTechnicianAssigned(actor, null, at));
        assertFalse(query.isLabTechnicianAssigned(actor, room, null));
        when(accounts.activeStaff(actor)).thenReturn(Optional.empty());
        assertFalse(query.isLabTechnicianAssigned(actor, room, at));
        when(accounts.activeStaff(actor)).thenReturn(Optional.of(new StaffAccountDirectory.Entry(
                UUID.randomUUID(), "", "", AccountType.LAB_TECHNICIAN)));
        assertFalse(query.isLabTechnicianAssigned(actor, room, at));
        verifyNoInteractions(workShifts);
    }
    @Test void activeTechnicianWithCurrentAssignmentIsAuthorizedForExactRoomAndAccount() {
        active(AccountType.IMAGING_TECHNICIAN);
        when(workShifts.findActiveStaffProfileIds(actor, room, at)).thenReturn(List.of(UUID.randomUUID()));
        var port = new StaffDiagnosticRoomStatusAdapter(query, Clock.fixed(at, ZoneOffset.UTC));
        var result = port.authorizeAssignedTechnician(room, actor);
        assertTrue(result.active()); assertEquals(actor, result.actorId()); assertEquals(room, result.roomId());
        verify(workShifts).findActiveStaffProfileIds(actor, room, at);
    }
    @Test void missingCurrentAssignmentIsRejectedByOwnerQuery() {
        active(AccountType.IMAGING_TECHNICIAN);
        assertFalse(query.isImagingTechnicianAssigned(actor, room, at));
        verify(workShifts).findActiveStaffProfileIds(actor, room, at);
    }
    @Test void inactiveOrMissingAccountFailsBeforeAssignmentRead() {
        when(accounts.activeStaff(actor)).thenReturn(Optional.empty());
        assertFalse(query.isImagingTechnicianAssigned(actor, room, at)); verifyNoInteractions(assignments);
    }
    @ParameterizedTest @EnumSource(value = AccountType.class, names = "IMAGING_TECHNICIAN", mode = EnumSource.Mode.EXCLUDE)
    void otherRolesCannotUseTechnicianScope(AccountType role) {
        active(role); assertFalse(query.isImagingTechnicianAssigned(actor, room, at)); verifyNoInteractions(assignments);
    }
    @Test void mismatchedAccountEvidenceFailsClosed() {
        when(accounts.activeStaff(actor)).thenReturn(Optional.of(new StaffAccountDirectory.Entry(UUID.randomUUID(), "", "", AccountType.IMAGING_TECHNICIAN)));
        assertFalse(query.isImagingTechnicianAssigned(actor, room, at)); verifyNoInteractions(assignments);
    }
    @Test void nullIdentifiersAndInstantFailBeforeReads() {
        assertFalse(query.isImagingTechnicianAssigned(null, room, at));
        assertFalse(query.isImagingTechnicianAssigned(actor, null, at));
        assertFalse(query.isImagingTechnicianAssigned(actor, room, null)); verifyNoInteractions(accounts, assignments);
    }
    @Test void persistenceFailureDoesNotBecomeAuthorization() {
        active(AccountType.IMAGING_TECHNICIAN);
        when(workShifts.findActiveStaffProfileIds(actor, room, at)).thenThrow(new IllegalStateException("unavailable"));
        assertThrows(IllegalStateException.class, () -> query.isImagingTechnicianAssigned(actor, room, at));
    }
    @Test void diagnosticStatusUsesRealAssignmentCompositionWithoutImagingRuntime() {
        active(AccountType.IMAGING_TECHNICIAN);
        when(workShifts.findActiveStaffProfileIds(actor, room, at)).thenReturn(List.of(UUID.randomUUID()));
        var requests = mock(fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalServiceOrderExecutionPort.class);
        org.springframework.beans.factory.ObjectProvider<fu.fa26.sep490.g58.otcms_be.diagnostic.integration.VisitDiagnosticReadPort> visitPorts = mock(org.springframework.beans.factory.ObjectProvider.class);
        org.springframework.beans.factory.ObjectProvider<fu.fa26.sep490.g58.otcms_be.diagnostic.integration.RoomStatusAccessPort> roomPorts = mock(org.springframework.beans.factory.ObjectProvider.class);
        when(roomPorts.getIfAvailable()).thenReturn(new StaffDiagnosticRoomStatusAdapter(query, Clock.fixed(at, ZoneOffset.UTC)));
        UUID requestId = UUID.randomUUID();
        var request = new fu.fa26.sep490.g58.otcms_be.diagnostic.ImagingExecutionTestFixtures.Row(requestId,
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), room, "MRI",
                fu.fa26.sep490.g58.otcms_be.diagnostic.model.entity.enums.DiagnosticRequestStatus.PENDING, null, null, null);
        when(requests.find(requestId)).thenReturn(Optional.of(fu.fa26.sep490.g58.otcms_be.diagnostic.ImagingExecutionTestFixtures.execution(request)));
        var service = new fu.fa26.sep490.g58.otcms_be.diagnostic.service.impl.DiagnosticStatusServiceImpl(requests, visitPorts, roomPorts, mock(fu.fa26.sep490.g58.otcms_be.patient.service.PatientClinicalIdentityQueryService.class));
        var technician = fu.fa26.sep490.g58.otcms_be.diagnostic.model.DiagnosticActor.user(actor,
                fu.fa26.sep490.g58.otcms_be.common.security.AccountRole.IMAGING_TECHNICIAN);
        assertEquals(requestId, service.getStatus(technician, requestId).requestId());
        when(workShifts.findActiveStaffProfileIds(actor, room, at)).thenReturn(List.of());
        assertThrows(fu.fa26.sep490.g58.otcms_be.diagnostic.exception.DiagnosticOperationException.class,
                () -> service.getStatus(technician, requestId));
        verifyNoInteractions(visitPorts);
    }

    void active(AccountType role) {
        when(accounts.activeStaff(actor)).thenReturn(Optional.of(new StaffAccountDirectory.Entry(actor, "", "", role)));
    }
}
