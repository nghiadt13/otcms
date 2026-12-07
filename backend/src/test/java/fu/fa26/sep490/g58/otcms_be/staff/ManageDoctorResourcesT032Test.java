package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.exception.ResourceMutationBlockedException;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.StaffProfileJpaEntity;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.model.entity.DoctorWorkShiftJpaEntity;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.ManageDoctorResourcesServiceImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ManageDoctorResourcesT032Test {
    private static final Instant START = Instant.parse("2026-10-20T09:00:00Z");
    private static final Instant END = Instant.parse("2026-10-20T10:00:00Z");
    private final UUID doctorId = UUID.randomUUID();
    private final UUID actorId = UUID.randomUUID();
    private final UUID shiftId = UUID.randomUUID();
    private final AuthenticatedAccount admin = new AuthenticatedAccount(actorId, AccountRole.ADMIN, UUID.randomUUID());

    @Mock private StaffProfileRepository profiles;
    @Mock private DoctorWorkShiftRepository shifts;
    @Mock private DoctorProfileIdentityQueryService audits;
    @Mock private AuditLogWriter auditLogs;
    @Mock private AppointmentMutationImpactService appointments;
    @Mock private VisitMutationImpactService visits;
    @Mock private CoordinationGuardService guard;
    private ManageDoctorResourcesServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new ManageDoctorResourcesServiceImpl(profiles, shifts, audits, auditLogs, appointments, visits,
                guard, Clock.fixed(START, ZoneOffset.UTC));
    }

    @Test
    void deletingShiftThatRemovesBookingCoverageReturnsMinimalImpactAndDoesNotWrite() {
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, START, END);
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(shift));
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(shift));
        when(appointments.findProtectedBookingIntervals(doctorId)).thenReturn(List.of(
                new AppointmentMutationImpactService.OccupiedBookingInterval(START, END)));
        when(visits.findActiveCareIntervals(doctorId)).thenReturn(List.of());

        ResourceMutationBlockedException failure = assertThrows(ResourceMutationBlockedException.class,
                () -> service.deleteShift(doctorId, shiftId, admin, "t032-correlation"));

        assertEquals("WORK_SHIFT", failure.impact().getResourceType());
        assertEquals(shiftId, failure.impact().getResourceId());
        assertTrue(failure.impact().isBlocked());
        assertEquals(1, failure.impact().getAffectedBookingCount());
        assertFalse(failure.impact().isActiveCareBlocks());
        verify(guard).acquire();
        verify(shifts, never()).delete(any(DoctorWorkShiftJpaEntity.class));
        verify(auditLogs, never()).record(any());
    }

    @Test
    void removingShiftIsAllowedWhenAnotherShiftCoversProtectedBooking() {
        UUID replacementId = UUID.randomUUID();
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, START, END);
        var replacement = new DoctorWorkShiftJpaEntity(replacementId, doctorId, START.minusSeconds(60), END.plusSeconds(60));
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(shift));
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(shift, replacement));
        when(appointments.findProtectedBookingIntervals(doctorId)).thenReturn(List.of(
                new AppointmentMutationImpactService.OccupiedBookingInterval(START, END)));
        when(visits.findActiveCareIntervals(doctorId)).thenReturn(List.of());

        service.deleteShift(doctorId, shiftId, admin, "t032-correlation");

        verify(shifts).delete(shift);
        verify(auditLogs).record(org.mockito.ArgumentMatchers.argThat(entry -> entry.entityId().equals(shiftId)
                && entry.action().equals("CANCEL_STAFF_SHIFT") && entry.actorAccountId().equals(actorId)));
    }

    @Test
    void impactReadFailureFailsClosedAsDependencyUnavailable() {
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, START, END);
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(shift));
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(shift));
        when(appointments.findProtectedBookingIntervals(doctorId))
                .thenThrow(new IllegalStateException("owner query unavailable"));

        var failure = assertThrows(fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.deleteShift(doctorId, shiftId, admin, "t032-correlation"));

        assertEquals("DEPENDENCY_UNAVAILABLE", failure.getMessage());
        verify(shifts, never()).delete(any(DoctorWorkShiftJpaEntity.class));
        verify(auditLogs, never()).record(any());
    }

    @Test
    void creatingAndDeletingDoctorShiftRecordsActionsAndDoctorName() {
        Instant start = START.plusSeconds(60), end = END.plusSeconds(60);
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, start, end);
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(), List.of(shift));
        when(shifts.save(any())).thenAnswer(call -> call.getArgument(0));
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(shift));
        when(audits.findDoctorNames(List.of(doctorId))).thenReturn(java.util.Map.of(doctorId, "BS. An"));

        String mdcKey = fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter.MDC_KEY;
        org.slf4j.MDC.put(mdcKey, "outer");
        try {
            org.mockito.Mockito.doAnswer(call -> { assertEquals("correlation", org.slf4j.MDC.get(mdcKey)); return null; })
                    .when(auditLogs).record(any());
            service.createShift(doctorId, start, end, admin, "correlation");
            service.deleteShift(doctorId, shiftId, admin, "correlation");
            assertEquals("outer", org.slf4j.MDC.get(mdcKey));
        } finally { org.slf4j.MDC.remove(mdcKey); }

        var entries = org.mockito.ArgumentCaptor.forClass(AuditEntry.class);
        verify(auditLogs, org.mockito.Mockito.times(2)).record(entries.capture());
        assertEquals(List.of("CREATE_STAFF_SHIFT", "CANCEL_STAFF_SHIFT"),
                entries.getAllValues().stream().map(AuditEntry::action).toList());
        assertTrue(entries.getAllValues().stream().allMatch(entry -> "BS. An".equals(entry.recordLabel())));
        assertTrue(entries.getAllValues().stream().allMatch(entry -> START.equals(entry.occurredAt())));
    }

    @Test
    void creatingPastScheduleDoesNotAcquireLockOrWrite() {
        var failure = assertThrows(fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.createShift(doctorId, START.minusSeconds(60), END, admin, "correlation"));
        assertEquals("DOCTOR_RESOURCE_IN_PAST", failure.getMessage());
        org.mockito.Mockito.verifyNoInteractions(guard, shifts, audits);
    }

    @Test
    void historicalShiftCannotBeMovedToFutureOrDeleted() {
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, START.minusSeconds(3600), START.minusSeconds(60));
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(shift));
        assertThrows(fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.deleteShift(doctorId, shiftId, admin, "correlation"));
        assertThrows(fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.updateShift(doctorId, shiftId, END, END.plusSeconds(3600), admin, "correlation"));
        verify(shifts, never()).delete(any());
        verify(shifts, never()).save(any());
    }

    @Test
    void directoryStateChangeWritesDoctorProfileAuditWithObjectSnapshots() {
        var profile = new StaffProfileJpaEntity(doctorId, UUID.randomUUID(), "BS. An", null);
        profile.becomeDoctor("s", "q", "b", "c", true);
        when(profiles.findByIdAndDoctorTrue(doctorId)).thenReturn(Optional.of(profile));
        when(profiles.save(profile)).thenReturn(profile);

        service.updateDirectoryState(doctorId, false, false, true, admin, "t032-correlation");

        var entry = org.mockito.ArgumentCaptor.forClass(AuditEntry.class);
        verify(auditLogs).record(entry.capture());
        assertEquals("staff_resource_audits", entry.getValue().source());
        assertEquals("STAFF_PROFILE", entry.getValue().category());
        assertEquals("UPDATE_STAFF_PROFILE", entry.getValue().action());
        assertEquals("DOCTOR_PROFILE", entry.getValue().recordType());
        assertEquals(doctorId, entry.getValue().entityId());
        assertEquals("BS. An", entry.getValue().recordLabel());
        assertEquals(actorId, entry.getValue().actorAccountId());
        assertTrue(entry.getValue().visibleInActivityLog());
        assertEquals(java.util.Map.of("publiclyVisible", true, "acceptingNewBookings", false,
                "inActiveDirectory", true), entry.getValue().beforeState());
        assertEquals(java.util.Map.of("publiclyVisible", false, "acceptingNewBookings", false,
                "inActiveDirectory", true), entry.getValue().afterState());
    }

    @Test
    void updateShiftPersistsNewIntervalRecordsAuditAndBlocksOverlapOrProtectedCoverage() {
        Instant oldStart = START.plusSeconds(300), oldEnd = END.plusSeconds(300);
        Instant newStart = START.plusSeconds(600), newEnd = END.plusSeconds(600);
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, oldStart, oldEnd);
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(shift));
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(shift));
        when(appointments.findProtectedBookingIntervals(doctorId)).thenReturn(List.of());
        when(visits.findActiveCareIntervals(doctorId)).thenReturn(List.of());
        when(shifts.save(shift)).thenReturn(shift);
        when(audits.findDoctorNames(List.of(doctorId))).thenReturn(java.util.Map.of(doctorId, "BS. An"));

        var updated = service.updateShift(doctorId, shiftId, newStart, newEnd, admin, "t032-update");

        assertEquals(newStart, updated.getStartsAt());
        assertEquals(newEnd, updated.getEndsAt());
        verify(auditLogs).record(org.mockito.ArgumentMatchers.argThat(e -> "UPDATE_STAFF_SHIFT".equals(e.action())
                && shiftId.equals(e.entityId())));

        var conflictingShift = new DoctorWorkShiftJpaEntity(UUID.randomUUID(), doctorId, newStart, newEnd);
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(shift, conflictingShift));
        assertEquals("DOCTOR_SHIFT_OVERLAP", assertThrows(
                fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.updateShift(doctorId, shiftId, newStart, newEnd, admin, "t032-overlap")).getMessage());
    }

    @Test
    void assessImpactReportsProtectedBookingsAndRejectsInvalidArguments() {
        assertEquals("ACCESS_DENIED", assertThrows(
                fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.assessImpact(doctorId, "SHIFT", shiftId, START, END, null)).getMessage());
        assertEquals("DOCTOR_RESOURCE_REQUEST_INVALID", assertThrows(
                fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.assessImpact(doctorId, "OTHER", shiftId, START, END, admin)).getMessage());

        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        var shift = new DoctorWorkShiftJpaEntity(shiftId, doctorId, START, END);
        when(shifts.findAllByDoctorProfileIdOrderByStartsAtAscIdAsc(doctorId)).thenReturn(List.of(shift));
        when(appointments.findProtectedBookingIntervals(doctorId)).thenReturn(List.of(
                new AppointmentMutationImpactService.OccupiedBookingInterval(START, END)));
        when(visits.findActiveCareIntervals(doctorId)).thenReturn(List.of());

        var impact = service.assessImpact(doctorId, "SHIFT", shiftId, START.plusSeconds(3600), END.plusSeconds(3600), admin);

        assertTrue(impact.isBlocked());
        assertEquals(1, impact.getAffectedBookingCount());
        assertFalse(impact.isActiveCareBlocks());
    }

    @Test
    void ongoingShiftCanBePublishedWhileEndedShiftIsRejected() {
        var ongoing = new DoctorWorkShiftJpaEntity(shiftId, doctorId, START.minusSeconds(1800), END);
        var ended = new DoctorWorkShiftJpaEntity(UUID.randomUUID(), doctorId, START.minusSeconds(3600), START);
        when(profiles.existsByIdAndDoctorTrue(doctorId)).thenReturn(true);
        when(shifts.findByIdAndDoctorProfileId(shiftId, doctorId)).thenReturn(Optional.of(ongoing));
        when(shifts.findByIdAndDoctorProfileId(ended.getId(), doctorId)).thenReturn(Optional.of(ended));

        var published = service.publishShift(doctorId, shiftId, admin, "publish-ongoing");

        assertTrue(published.isBookingPublished());
        var failure = assertThrows(fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException.class,
                () -> service.publishShift(doctorId, ended.getId(), admin, "publish-ended"));
        assertEquals("DOCTOR_RESOURCE_IN_PAST", failure.getMessage());
    }
}
