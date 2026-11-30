package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.integration.servicecatalog.ServiceCatalogClinicalAdapter;
import fu.fa26.sep490.g58.otcms_be.clinical.model.ClinicalServiceType;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.*;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.*;
import fu.fa26.sep490.g58.otcms_be.clinical.service.*;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalImagingRequestService.*;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.*;
import fu.fa26.sep490.g58.otcms_be.idempotency.model.dto.IdempotencyReplay;
import fu.fa26.sep490.g58.otcms_be.idempotency.service.IdempotencyService;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ClinicalImagingRequestServiceImplTest {
    private final VisitClinicalContextPort visits = mock(VisitClinicalContextPort.class);
    private final ClinicServiceCatalogPort catalog = mock(ClinicServiceCatalogPort.class);
    private final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
    private final ClinicalOrderingRoundRepository rounds = mock(ClinicalOrderingRoundRepository.class);
    private final Map<UUID, ClinicalOrderingRoundJpaEntity> roundRows = new LinkedHashMap<>();
    private final fu.fa26.sep490.g58.otcms_be.diagnostic.service.DiagnosticImagingRequestRegistration diagnostic =
            mock(fu.fa26.sep490.g58.otcms_be.diagnostic.service.DiagnosticImagingRequestRegistration.class);
    private final Map<UUID, ServiceOrderJpaEntity> orderRows = new LinkedHashMap<>();
    private final UUID visitId = UUID.randomUUID(), patientId = UUID.randomUUID(), doctorId = UUID.randomUUID();
    private final UUID serviceId = UUID.randomUUID();
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-04T10:30:00.123456789Z"), ZoneOffset.UTC);
    private final Map<String, IdempotencyReplay> records = new HashMap<>();
    private final IdempotencyService store = fakeIdempotencyService(records);
    private final ClinicalImagingRequestService service = serviceUsing(catalog);

    @BeforeEach void setUp() {
        when(visits.getVisitContext(visitId)).thenReturn(new VisitClinicalContextPort.ClinicalVisitContext(visitId, patientId, doctorId, true));
        when(catalog.getService(serviceId)).thenReturn(snapshot(ClinicalServiceType.IMAGING, true));
        when(rounds.save(any())).thenAnswer(invocation -> {
            ClinicalOrderingRoundJpaEntity value = invocation.getArgument(0); roundRows.put(value.getId(), value); return value;
        });
        when(rounds.findById(any())).thenAnswer(invocation -> Optional.ofNullable(roundRows.get(invocation.getArgument(0))));
        when(rounds.findTopByVisitIdOrderByRoundNumberDesc(any())).thenAnswer(invocation -> roundRows.values().stream()
                .filter(round -> round.getVisitId().equals(invocation.getArgument(0)))
                .max(Comparator.comparingInt(ClinicalOrderingRoundJpaEntity::getRoundNumber)));
        when(orders.save(any())).thenAnswer(invocation -> {
            ServiceOrderJpaEntity value = invocation.getArgument(0); orderRows.put(value.getId(), value); return value;
        });
        when(orders.findByOrderingRoundId(any())).thenAnswer(invocation -> orderRows.values().stream()
                .filter(order -> order.getOrderingRoundId().equals(invocation.getArgument(0))).toList());
    }

    @Test void consentIsRequiredBeforeAnyWrite() {
        var command = command("no-consent");
        assertCode("MSG-39", () -> service.submit(new ImagingRequestCommand(command.visitId(), command.doctorProfileId(),
                command.idempotencyKey(), command.orders(), false)));
        assertNoWrites(); verifyNoInteractions(diagnostic);
    }

    @Test void doctorSubmissionAndReplayNeverCreateDiagnosticWork() {
        var first = service.submit(command("consented"));
        assertEquals(1, orderRows.size());
        assertEquals(fu.fa26.sep490.g58.otcms_be.clinical.model.ServiceOrderPaymentStatus.PENDING_PAYMENT,
                first.round().orders().getFirst().paymentStatus());
        service.submit(command("consented"));
        verifyNoInteractions(diagnostic);
    }

    @Test void firstSubmissionCreatesOneRoundMultipleImagingOrdersAndDurableReplay() {
        // A round may not repeat a service (MSG-42), so the second order uses another imaging service.
        UUID otherServiceId = UUID.randomUUID();
        when(catalog.getService(otherServiceId)).thenReturn(new ClinicServiceCatalogPort.ClinicalServiceSnapshot(
                otherServiceId, "X-ray Ankle", ClinicalServiceType.IMAGING, new BigDecimal("250000.00"), true));
        var otherOrder = new ImagingOrderRequest(otherServiceId, "Suspected injury", "LEFT_ANKLE", "Weight-bearing");
        var result = service.submit(new ImagingRequestCommand(visitId, doctorId, " key ", List.of(order(), otherOrder), true));
        assertFalse(result.replayed());
        assertEquals(2, orderRows.size());
        assertEquals(1, result.round().roundNumber());
        assertEquals(Instant.parse("2026-11-04T10:30:00.123456Z"), result.round().orderedAt());
        assertEquals(1, roundRows.size());
        assertTrue(orderRows.values().stream().allMatch(order -> result.round().id().equals(order.getOrderingRoundId())));
        var recorded = records.values().stream().findFirst().orElseThrow();
        assertTrue(recorded.requestFingerprint().matches("[0-9a-f]{64}"));
        assertEquals(result.round().id(), recorded.resourceId());
        assertTrue(result.round().orders().stream().allMatch(value -> value.serviceType() == ClinicalServiceType.IMAGING));
    }

    @Test void exactRetryReturnsSameRoundIdsCodesAndSnapshotsWithoutCatalogOrWrites() {
        var first = service.submit(command("key"));
        clearInvocations(catalog, orders, visits);
        when(catalog.getService(any())).thenThrow(new IllegalStateException("Catalog unavailable after initial commit"));
        var replay = service.submit(command("key"));
        assertTrue(replay.replayed()); assertEquals(first.round(), replay.round());
        verifyNoInteractions(catalog);
        verify(orders, never()).save(any());
        verify(visits).getVisitContext(visitId);
        assertEquals(1, orderRows.size());
    }

    @ParameterizedTest @ValueSource(strings = {"visit", "service", "reason", "bodyArea", "instructions"})
    void keyReuseWithChangedCanonicalFieldConflicts(String change) {
        service.submit(command("key"));
        var value = order();
        var changed = new ImagingOrderRequest(change.equals("service") ? UUID.randomUUID() : serviceId,
                change.equals("reason") ? "Different reason" : value.clinicalReason(),
                change.equals("bodyArea") ? "LEFT_KNEE" : value.bodyArea(),
                change.equals("instructions") ? "Different instructions" : value.instructions());
        assertCode("IDEMPOTENCY_CONFLICT", () -> service.submit(new ImagingRequestCommand(
                change.equals("visit") ? UUID.randomUUID() : visitId, doctorId, "key", List.of(changed), true)));
        assertEquals(1, orderRows.size());
    }

    @Test void differentKeyCreatesAnotherRoundAndDoctorScopeIsIndependent() {
        var first = service.submit(command("key"));
        var second = service.submit(command("other-key"));
        assertNotEquals(first.round().id(), second.round().id()); assertEquals(2, second.round().roundNumber());
        UUID otherDoctor = UUID.randomUUID(), otherVisit = UUID.randomUUID();
        when(visits.getVisitContext(otherVisit)).thenReturn(new VisitClinicalContextPort.ClinicalVisitContext(otherVisit, patientId, otherDoctor, true));
        var third = service.submit(new ImagingRequestCommand(otherVisit, otherDoctor, "key", List.of(order()), true));
        assertFalse(third.replayed()); assertEquals(3, orderRows.size());
    }

    @ParameterizedTest @ValueSource(strings = {"LABORATORY", "OTHER"})
    void nonImagingCatalogTypesAreRejectedBeforeAnyWrite(String type) {
        when(catalog.getService(serviceId)).thenReturn(snapshot(ClinicalServiceType.valueOf(type), true));
        assertCode("MSG-39", () -> service.submit(command("key")));
        assertNoWrites();
    }

    @Test void examinationCatalogServiceIsRejectedByRealCatalogAdapterBeforeAnyWrite() {
        var publicCatalog = mock(fu.fa26.sep490.g58.otcms_be.servicecatalog.service.GetClinicServiceCatalogService.class);
        when(publicCatalog.getService(serviceId)).thenReturn(new fu.fa26.sep490.g58.otcms_be.servicecatalog.model.ClinicService(
                serviceId, "Examination", null, BigDecimal.TEN, Duration.ofMinutes(20), Duration.ZERO, true, true));
        var withRealAdapter = serviceUsing(new ServiceCatalogClinicalAdapter(publicCatalog));
        assertCode("MSG-39", () -> withRealAdapter.submit(command("key")));
        assertNoWrites();
    }

    @ParameterizedTest @ValueSource(strings = {"missing", "inactive", "negativePrice", "invalidPrecision"})
    void invalidCatalogSnapshotsCannotCommit(String invalid) {
        var snapshot = snapshot(ClinicalServiceType.IMAGING, !invalid.equals("inactive"));
        if (invalid.equals("missing")) snapshot = null;
        if (invalid.equals("negativePrice") || invalid.equals("invalidPrecision")) snapshot =
                new ClinicServiceCatalogPort.ClinicalServiceSnapshot(serviceId, "X-ray Knee", ClinicalServiceType.IMAGING,
                        new BigDecimal(invalid.equals("negativePrice") ? "-1" : "1.001"), true);
        when(catalog.getService(serviceId)).thenReturn(snapshot);
        assertCode("MSG-39", () -> service.submit(command("key"))); assertNoWrites();
    }

    @ParameterizedTest @ValueSource(strings = {"missing", "wrongDoctor", "notAllowed", "noPatient"})
    void visitAuthorizationFailsBeforeCatalogOrWrites(String problem) {
        when(visits.getVisitContext(visitId)).thenReturn(problem.equals("missing") ? null :
                new VisitClinicalContextPort.ClinicalVisitContext(visitId, problem.equals("noPatient") ? null : patientId,
                        problem.equals("wrongDoctor") ? UUID.randomUUID() : doctorId, !problem.equals("notAllowed")));
        String code = switch (problem) { case "missing" -> "MSG-41"; case "wrongDoctor" -> "MSG-40";
            case "notAllowed" -> "MSG-42"; default -> "MSG-39"; };
        assertCode(code, () -> service.submit(command("key")));
        verifyNoInteractions(catalog); assertNoWrites();
    }

    @Test void retryRechecksVisitAuthorizationAndDoesNotCreateMoreWork() {
        service.submit(command("key"));
        when(visits.getVisitContext(visitId)).thenReturn(new VisitClinicalContextPort.ClinicalVisitContext(visitId, patientId, doctorId, false));
        assertCode("MSG-42", () -> service.submit(command("key")));
        assertEquals(1, orderRows.size());
    }

    @Test void commandValidationRejectsMissingBlankAndOversizedKeysAndInvalidOrders() {
        for (String key : Arrays.asList(null, " ", "k".repeat(129))) {
            assertCode("MSG-39", () -> service.submit(command(key)));
        }
        for (List<ImagingOrderRequest> items : Arrays.<List<ImagingOrderRequest>>asList(null, List.of(), Arrays.asList((ImagingOrderRequest) null),
                List.of(new ImagingOrderRequest(null, "Reason", "Knee", null)),
                List.of(new ImagingOrderRequest(serviceId, " ", "Knee", null)),
                List.of(new ImagingOrderRequest(serviceId, "Reason", " ", null)))) {
            assertCode("MSG-39", () -> service.submit(new ImagingRequestCommand(visitId, doctorId, "key", items, true)));
        }
        verifyNoInteractions(visits, catalog); assertNoWrites();
    }

    @Test void fingerprintIsStableUnambiguousAndSensitiveToOrderAndNullInstructions() {
        var first = new ImagingOrderRequest(serviceId, "a\nb", "c", null);
        var second = new ImagingOrderRequest(serviceId, "a", "b\nc", "");
        var a = new ImagingRequestCommand(visitId, doctorId, "key", List.of(first, second), true);
        var b = new ImagingRequestCommand(visitId, doctorId, "other-key", List.of(first, second), true);
        String hash = ClinicalImagingRequestFingerprint.fingerprint(a);
        assertEquals(hash, ClinicalImagingRequestFingerprint.fingerprint(b));
        assertNotEquals(hash, ClinicalImagingRequestFingerprint.fingerprint(new ImagingRequestCommand(visitId, doctorId, "key", List.of(second, first), true)));
        assertNotEquals(ClinicalImagingRequestFingerprint.fingerprint(new ImagingRequestCommand(visitId, doctorId, "key", List.of(first), true)),
                ClinicalImagingRequestFingerprint.fingerprint(new ImagingRequestCommand(visitId, doctorId, "key",
                        List.of(new ImagingOrderRequest(serviceId, "a\nb", "c", "")), true)));
    }

    @Test void replayKeyIsRecordedOncePerRound() {
        var first = service.submit(command("key"));
        var replay = service.submit(command("key"));
        assertTrue(replay.replayed());
        assertEquals(first.round().id(), replay.round().id());
        assertEquals(1, roundRows.size());
    }

    private ClinicalImagingRequestService serviceUsing(ClinicServiceCatalogPort catalogPort) {
        var preparation = new ClinicalOrderPreparationService(visits, catalogPort);
        var writer = new ClinicalOrderingTransactionService(orders, rounds, clock,
                mock(fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService.class), preparation, store);
        return new ClinicalImagingRequestServiceImpl(new ClinicalImagingRequestTransactionService(preparation, writer, orders, rounds, clock,
                mock(fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService.class),
                mock(fu.fa26.sep490.g58.otcms_be.clinical.service.VisitConclusionPort.class), store));
    }

    /** In-memory stand-in for idempotency_records: one record per (scope, owner, key), like V137's unique index. */
    private static IdempotencyService fakeIdempotencyService(Map<String, IdempotencyReplay> records) {
        var store = mock(IdempotencyService.class);
        when(store.find(any(), any(), any())).thenAnswer(call -> Optional.ofNullable(
                records.get(recordKey(call.getArgument(0), call.getArgument(1), call.getArgument(2)))));
        when(store.record(any(), any(), any(), any(), any())).thenAnswer(call -> {
            String key = recordKey(call.getArgument(0), call.getArgument(1), call.getArgument(2));
            if (records.containsKey(key)) return false;
            records.put(key, new IdempotencyReplay(call.getArgument(3), call.getArgument(4), Instant.EPOCH));
            return true;
        });
        return store;
    }
    private static String recordKey(Object scope, Object owner, Object key) { return scope + "|" + owner + "|" + key; }

    private ImagingRequestCommand command(String key) { return new ImagingRequestCommand(visitId, doctorId, key, List.of(order()), true); }
    private ImagingOrderRequest order() { return new ImagingOrderRequest(serviceId, "Suspected injury", "RIGHT_KNEE", "Weight-bearing"); }
    private ClinicServiceCatalogPort.ClinicalServiceSnapshot snapshot(ClinicalServiceType type, boolean active) {
        return new ClinicServiceCatalogPort.ClinicalServiceSnapshot(serviceId, "X-ray Knee", type, new BigDecimal("250000.00"), active);
    }
    private void assertNoWrites() {
        verify(orders, never()).save(any());
        verify(rounds, never()).save(any());
    }
    private static void assertCode(String code, org.junit.jupiter.api.function.Executable action) {
        assertEquals(code, assertThrows(ClinicalOperationException.class, action).code());
    }
}
