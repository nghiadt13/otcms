package fu.fa26.sep490.g58.otcms_be.visit;

import fu.fa26.sep490.g58.otcms_be.visit.service.impl.VisitAuditRecorder;
import fu.fa26.sep490.g58.otcms_be.appointment.model.AvailableSlot;
import fu.fa26.sep490.g58.otcms_be.appointment.model.SlotAvailabilityRequest;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GenerateAvailableSlotsService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.idempotency.model.dto.IdempotencyReplay;
import fu.fa26.sep490.g58.otcms_be.idempotency.model.IdempotencyScope;
import fu.fa26.sep490.g58.otcms_be.idempotency.service.IdempotencyService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.exception.ClinicServiceException;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicServiceType;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.GetClinicServiceCatalogService;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.ClinicServiceBookingQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.ExamQueueEntry;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitExamStatus;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.ClinicVisitJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitRoomJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.ClinicVisitJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitRoomJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInReceptionQueueEntryJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.VisitCareAssignmentRepository;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.VisitCareAssignmentJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.service.CreateWalkInVisitCommand;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitExamQueueService;
import fu.fa26.sep490.g58.otcms_be.visit.service.impl.CreateWalkInVisitServiceImpl;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.ZoneId;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class CreateWalkInVisitT043Test {
    private static final Instant ARRIVAL = Instant.parse("2026-10-18T15:00:00Z");
    private static final UUID ACTOR = UUID.fromString("c0bfb4db-09ac-4169-b9df-c82d23c0d53e");
    private static final UUID PATIENT = UUID.fromString("afddbb05-c553-4ea6-98e7-479f69e64278");
    private static final UUID VISIT = UUID.fromString("5f2fd088-c59a-463e-b70b-8ae87c281ed2");
    private static final UUID DOCTOR = UUID.fromString("11111111-2222-4333-8444-555555555555");
    private static final UUID OTHER_DOCTOR = UUID.fromString("66666666-7777-4888-8999-aaaaaaaaaaaa");
    private static final UUID SERVICE = UUID.fromString("9a9a9a9a-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    private static final UUID ROOM = UUID.fromString("12121212-3434-4565-8787-909090909090");
    private static final UUID SHIFT = UUID.fromString("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    private static final Instant SLOT_START = ARRIVAL;
    private static final Instant SLOT_END = ARRIVAL.plusSeconds(1800);
    private static final Instant SHIFT_START = ARRIVAL.minusSeconds(3600);
    private static final Instant SHIFT_END = ARRIVAL.plusSeconds(3600);

    private final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    private final ClinicVisitJpaRepository visits = mock(ClinicVisitJpaRepository.class);
    private final IdempotencyService idempotency = mock(IdempotencyService.class);
    private final VisitAuditRecorder audits = mock(VisitAuditRecorder.class);
    private final WalkInReceptionQueueEntryJpaRepository queueEntries = mock(WalkInReceptionQueueEntryJpaRepository.class);
    private final VisitExamQueueService examQueue = mock(VisitExamQueueService.class);
    private final DoctorProfileIdentityQueryService doctorProfiles = mock(DoctorProfileIdentityQueryService.class);
    private final VisitCareAssignmentRepository careAssignments = mock(VisitCareAssignmentRepository.class);
    private final ClinicServiceBookingQueryService bookingServices = mock(ClinicServiceBookingQueryService.class);
    private final GenerateAvailableSlotsService slotEngine = mock(GenerateAvailableSlotsService.class);
    private final AppointmentBookingProperties bookingProperties = mock(AppointmentBookingProperties.class);
    private final GetClinicServiceCatalogService catalog = mock(GetClinicServiceCatalogService.class);
    private final VisitRoomJpaRepository rooms = mock(VisitRoomJpaRepository.class);
    private final fu.fa26.sep490.g58.otcms_be.auth.service.ReceptionistAccountAccessService receptionists = mock(fu.fa26.sep490.g58.otcms_be.auth.service.ReceptionistAccountAccessService.class);
    private CreateWalkInVisitServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new CreateWalkInVisitServiceImpl(guard, visits, idempotency, queueEntries, audits, receptionists,
                examQueue, doctorProfiles, careAssignments, bookingServices, slotEngine, bookingProperties,
                catalog, rooms, Clock.fixed(ARRIVAL, ZoneOffset.UTC));
        when(bookingProperties.clinicTimeZone()).thenReturn(ZoneId.of("Asia/Ho_Chi_Minh"));
        when(bookingServices.findActiveService(SERVICE, ClinicServiceBookingQueryService.BookingAudience.RECEPTIONIST))
                .thenReturn(new ClinicServiceBookingQueryService.BookableService(SERVICE, "Kham tong quat",
                        Duration.ofMinutes(30), Duration.ZERO, false));
        when(slotEngine.generate(any(SlotAvailabilityRequest.class))).thenReturn(List.of(
                new AvailableSlot(SERVICE, DOCTOR, SLOT_START, SLOT_END, SLOT_END, SHIFT, SHIFT_START, SHIFT_END)));
        when(catalog.getService(SERVICE)).thenReturn(examination(new BigDecimal("250000.00")));
        when(doctorProfiles.findDoctorNames(anyCollection())).thenReturn(Map.of(DOCTOR, "Dr Test"));
        when(visits.saveAndFlush(any(ClinicVisitJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(receptionists.isActiveReceptionistAccount(ACTOR)).thenReturn(true);
        when(queueEntries.saveAndFlush(any(QueueEntryJpaEntity.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(careAssignments.saveAndFlush(any(VisitCareAssignmentJpaEntity.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(idempotency.record(eq(IdempotencyScope.WALK_IN_VISIT), eq(ACTOR), eq("key-1"), anyString(), any()))
                .thenReturn(true);
    }

    @Test
    void acquiresGuardBeforeReplayLookupAndPersistsAllEvidenceWithOneInstant() {
        UUID priorAppointmentId = UUID.randomUUID();
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1")).thenReturn(Optional.empty());
        when(examQueue.find(any())).thenReturn(Optional.of(entry(VisitExamStatus.PENDING_PAYMENT, null, null)));

        var result = service.create(command(priorAppointmentId, DOCTOR, SERVICE));

        assertEquals(PATIENT, result.patientProfileId());
        assertEquals(priorAppointmentId, result.priorAppointmentId());
        assertEquals(ARRIVAL, result.arrivedAt());
        assertEquals(VisitExamStatus.PENDING_PAYMENT, result.examStatus());
        assertNull(result.queueNumber());
        assertEquals("Dr Test", result.doctorName());
        assertEquals(new BigDecimal("250000.00"), result.feeAmount());
        ArgumentCaptor<ClinicVisitJpaEntity> visitCaptor = ArgumentCaptor.forClass(ClinicVisitJpaEntity.class);
        verify(visits).saveAndFlush(visitCaptor.capture());
        assertEquals(ARRIVAL, visitCaptor.getValue().getArrivedAt());
        assertEquals(ARRIVAL, visitCaptor.getValue().getCheckedInAt());
        verify(queueEntries).saveAndFlush(any(QueueEntryJpaEntity.class));
        ArgumentCaptor<VisitCareAssignmentJpaEntity> assignmentCaptor = ArgumentCaptor.forClass(VisitCareAssignmentJpaEntity.class);
        verify(careAssignments).saveAndFlush(assignmentCaptor.capture());
        assertEquals("RESERVED", assignmentCaptor.getValue().getStatus());
        assertEquals("WALK_IN_SLOT", assignmentCaptor.getValue().getStepCode());
        assertEquals(SLOT_START, assignmentCaptor.getValue().getStartsAt());
        assertEquals(SLOT_END, assignmentCaptor.getValue().getExpectedEnd());
        verify(audits).walkInCreated(eq(ACTOR), any(), eq(ARRIVAL), eq("correlation-1"));
        verify(audits).queueEntered(any(), any(), eq(ACTOR), eq("correlation-1"));
        verify(idempotency).record(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1",
                fingerprint(priorAppointmentId, DOCTOR, SERVICE, SHIFT, SLOT_START), visitCaptor.getValue().getId());
        verify(examQueue).createPendingPayment(any(), eq(DOCTOR), eq(SERVICE), eq(ARRIVAL));
        verify(examQueue, never()).enqueueWaiting(any(), any(), any(), any());
        var order = inOrder(guard, idempotency, receptionists, visits);
        order.verify(guard).acquire();
        order.verify(idempotency).find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1");
        order.verify(receptionists).isActiveReceptionistAccount(ACTOR);
        order.verify(visits).existsByPatientProfileIdAndStatus(PATIENT, "OPEN");
        order.verify(visits).saveAndFlush(any(ClinicVisitJpaEntity.class));
    }

    @Test
    void openVisitRejectsNewRequestWithoutCreatingEvidence() {
        when(visits.existsByPatientProfileIdAndStatus(PATIENT, "OPEN")).thenReturn(true);

        var failure = assertThrows(VisitOperationException.class, () -> service.create(command(null, DOCTOR, SERVICE)));

        assertEquals("PATIENT_HAS_OPEN_VISIT", failure.code());
        verify(visits, never()).saveAndFlush(any());
        verify(idempotency, never()).record(any(), any(), any(), any(), any());
        verifyNoInteractions(audits, queueEntries, careAssignments, examQueue);
    }

    @Test
    void freeServiceIsNumberedAtOnceWithoutPendingPayment() {
        when(catalog.getService(SERVICE)).thenReturn(examination(BigDecimal.ZERO));
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1")).thenReturn(Optional.empty());
        when(examQueue.find(any())).thenReturn(Optional.of(entry(VisitExamStatus.WAITING, 1, ROOM)));
        VisitRoomJpaEntity roomOfShift = room("Phong kham 2");
        when(rooms.findById(ROOM)).thenReturn(Optional.of(roomOfShift));

        var result = service.create(command(null, DOCTOR, SERVICE));

        assertEquals(VisitExamStatus.WAITING, result.examStatus());
        assertEquals(1, result.queueNumber());
        assertEquals("Phong kham 2", result.roomLabel());
        assertEquals(BigDecimal.ZERO, result.feeAmount());
        verify(examQueue).enqueueWaiting(any(), eq(DOCTOR), eq(SERVICE), eq(ARRIVAL));
        verify(examQueue, never()).createPendingPayment(any(), any(), any(), any());
    }

    @Test
    void exactReplayReturnsTheExistingVisitAfterAcquiringGuardAndWritesNothing() {
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1"))
                .thenReturn(Optional.of(new IdempotencyReplay(fingerprint(null, DOCTOR, SERVICE, SHIFT, SLOT_START), VISIT, ARRIVAL)));
        when(visits.findById(VISIT)).thenReturn(Optional.of(ClinicVisitJpaEntity.walkIn(VISIT, PATIENT, null, ACTOR, ARRIVAL)));
        when(examQueue.find(VISIT)).thenReturn(Optional.of(entry(VisitExamStatus.WAITING, 3, ROOM)));
        VisitRoomJpaEntity roomOfShift = room("Phong kham 1");
        when(rooms.findById(ROOM)).thenReturn(Optional.of(roomOfShift));

        var result = service.create(command(null, DOCTOR, SERVICE));

        assertEquals(VISIT, result.visitId());
        assertEquals(ARRIVAL, result.arrivedAt());
        assertEquals(3, result.queueNumber());
        assertEquals("Phong kham 1", result.roomLabel());
        verify(guard).acquire();
        verifyNoInteractions(slotEngine, careAssignments);
        verify(visits, never()).existsByPatientProfileIdAndStatus(any(), any());
        verify(idempotency, never()).record(any(), any(), any(), any(), any());
        verify(visits, never()).saveAndFlush(any());
        verifyNoInteractions(audits);
        verify(examQueue, never()).createPendingPayment(any(), any(), any(), any());
        verify(examQueue, never()).enqueueWaiting(any(), any(), any(), any());
    }

    @Test
    void conflictingReplayFailsBeforeWritingEvidence() {
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1"))
                .thenReturn(Optional.of(new IdempotencyReplay("different-fingerprint", VISIT, ARRIVAL)));

        var failure = assertThrows(VisitOperationException.class, () -> service.create(command(null, DOCTOR, SERVICE)));

        assertEquals("IDEMPOTENCY_CONFLICT", failure.code());
        verify(guard).acquire();
        verify(visits, never()).existsByPatientProfileIdAndStatus(any(), any());
        verify(visits, never()).saveAndFlush(any());
        verifyNoInteractions(audits);
    }

    @Test
    void sameKeyWithAnotherDoctorIsAConflict() {
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1"))
                .thenReturn(Optional.of(new IdempotencyReplay(fingerprint(null, DOCTOR, SERVICE, SHIFT, SLOT_START), VISIT, ARRIVAL)));

        var failure = assertThrows(VisitOperationException.class,
                () -> service.create(command(null, OTHER_DOCTOR, SERVICE)));

        assertEquals("IDEMPOTENCY_CONFLICT", failure.code());
        verify(visits, never()).saveAndFlush(any());
    }

    @Test
    void rejectsNonReceptionistBeforeDatabaseGuard() {
        var request = new CreateWalkInVisitCommand(ACTOR, AccountRole.PATIENT, PATIENT, null, DOCTOR, SERVICE,
                SHIFT, OffsetDateTime.parse("2026-10-18T22:00:00+07:00"), "key-1", "correlation-1");

        var failure = assertThrows(VisitOperationException.class, () -> service.create(request));

        assertEquals("ACCESS_DENIED", failure.code());
        verify(guard, never()).acquire();
    }

    @Test
    void unavailableOrUnpublishedSlotIsRejectedBeforeAnyWrite() {
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1")).thenReturn(Optional.empty());
        when(slotEngine.generate(any(SlotAvailabilityRequest.class))).thenReturn(List.of());

        var failure = assertThrows(VisitOperationException.class, () -> service.create(command(null, DOCTOR, SERVICE)));

        assertEquals("SLOT_UNAVAILABLE", failure.code());
        verify(guard).acquire();
        verifyNoInteractions(audits, queueEntries, careAssignments, examQueue);
        verify(visits, never()).saveAndFlush(any());
    }

    @Test
    void submittedShiftMustOwnTheRegeneratedSlot() {
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1")).thenReturn(Optional.empty());
        when(slotEngine.generate(any(SlotAvailabilityRequest.class))).thenReturn(List.of(
                new AvailableSlot(SERVICE, DOCTOR, SLOT_START, SLOT_END, SLOT_END, UUID.randomUUID(), SHIFT_START, SHIFT_END)));

        var failure = assertThrows(VisitOperationException.class, () -> service.create(command(null, DOCTOR, SERVICE)));

        assertEquals("SLOT_UNAVAILABLE", failure.code());
        verifyNoInteractions(examQueue);
        verify(visits, never()).saveAndFlush(any());
    }

    @Test
    void serviceMustBeActiveExaminationWithKnownId() {
        when(idempotency.find(IdempotencyScope.WALK_IN_VISIT, ACTOR, "key-1")).thenReturn(Optional.empty());
        when(catalog.getService(SERVICE)).thenReturn(new ClinicService(SERVICE, "Xet nghiem", "",
                ClinicServiceType.LABORATORY, new BigDecimal("90000"), Duration.ofMinutes(15), Duration.ZERO, false,
                true));
        assertEquals("VALIDATION_FAILED", assertThrows(VisitOperationException.class,
                () -> service.create(command(null, DOCTOR, SERVICE))).code());

        when(catalog.getService(SERVICE)).thenReturn(new ClinicService(SERVICE, "Kham cu", "",
                ClinicServiceType.EXAMINATION, new BigDecimal("90000"), Duration.ofMinutes(30), Duration.ZERO, false,
                false));
        assertEquals("VALIDATION_FAILED", assertThrows(VisitOperationException.class,
                () -> service.create(command(null, DOCTOR, SERVICE))).code());

        when(catalog.getService(SERVICE)).thenThrow(new ClinicServiceException("SERVICE_NOT_FOUND"));
        assertEquals("VALIDATION_FAILED", assertThrows(VisitOperationException.class,
                () -> service.create(command(null, DOCTOR, SERVICE))).code());

        verifyNoInteractions(examQueue);
        verify(visits, never()).saveAndFlush(any());
    }

    private static CreateWalkInVisitCommand command(UUID priorAppointmentId, UUID doctorProfileId, UUID serviceId) {
        return new CreateWalkInVisitCommand(ACTOR, AccountRole.RECEPTIONIST, PATIENT, priorAppointmentId,
                doctorProfileId, serviceId, SHIFT, OffsetDateTime.parse("2026-10-18T22:00:00+07:00"),
                "key-1", "correlation-1");
    }

    private static ClinicService examination(BigDecimal price) {
        return new ClinicService(SERVICE, "Kham tong quat", "", ClinicServiceType.EXAMINATION, price,
                Duration.ofMinutes(30), Duration.ZERO, false, true);
    }

    private static ExamQueueEntry entry(VisitExamStatus status, Integer queueNumber, UUID roomId) {
        return new ExamQueueEntry(VISIT, DOCTOR, roomId, SERVICE, queueNumber, status, LocalDate.of(2026, 10, 18),
                ARRIVAL, null, null, null);
    }

    private static VisitRoomJpaEntity room(String label) {
        VisitRoomJpaEntity room = mock(VisitRoomJpaEntity.class);
        when(room.getDisplayLabel()).thenReturn(label);
        return room;
    }

    /** Same canonical form as CreateWalkInVisitServiceImpl. */
    private static String fingerprint(UUID priorAppointmentId, UUID doctorProfileId, UUID serviceId,
            UUID shiftId, Instant startTime) {
        String canonical = "visit-walk-in-v3\n" + ACTOR + "\n" + PATIENT + "\n"
                + (priorAppointmentId == null ? "" : priorAppointmentId) + "\n" + doctorProfileId + "\n"
                + serviceId + "\n" + shiftId + "\n" + startTime;
        try {
            return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(canonical.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new AssertionError(impossible);
        }
    }
}
