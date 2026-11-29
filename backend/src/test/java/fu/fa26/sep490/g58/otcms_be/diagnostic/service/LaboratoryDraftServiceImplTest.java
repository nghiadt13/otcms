package fu.fa26.sep490.g58.otcms_be.diagnostic.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.diagnostic.exception.DiagnosticOperationException;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.LaboratoryResultValue;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.entity.DiagnosticReportJpaEntity;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.entity.enums.DiagnosticFindingsVersionState;
import fu.fa26.sep490.g58.otcms_be.diagnostic.model.entity.enums.DiagnosticOperationOutcome;
import fu.fa26.sep490.g58.otcms_be.diagnostic.repository.DiagnosticReportJpaRepository;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.impl.LaboratoryDraftServiceImpl;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** UC-48: a laboratory result is released by the technician's approval alone; no report file is involved. */
class LaboratoryDraftServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-11-18T10:00:00Z");
    private final UUID orderId = UUID.randomUUID();
    private final UUID visitId = UUID.randomUUID();
    private final UUID sampleId = UUID.randomUUID();
    private final UUID accountId = UUID.randomUUID();

    private DiagnosticReportJpaEntity newDraft(Boolean abnormal) {
        var value = new LaboratoryResultValue("Glucose", "5.2", "mmol/L", "3.9-6.1", "", abnormal);
        return DiagnosticReportJpaEntity.laboratoryDraft(orderId, visitId, sampleId, accountId, List.of(value), NOW);
    }

    @Test
    void approvalReleasesCompleteValuesWithoutReport() {
        var draft = newDraft(false);
        draft.approveLaboratoryReport(accountId, NOW);
        assertEquals(DiagnosticFindingsVersionState.COMPLETED, draft.getState());
        assertEquals(NOW, draft.getReleasedAt());
        assertEquals(NOW, draft.getLaboratoryConfirmedAt());
        assertNull(draft.getReportId());
    }

    @Test
    void approvalRejectsValueWithoutAbnormalFlag() {
        var draft = newDraft(null);
        assertThrows(IllegalStateException.class, () -> draft.approveLaboratoryReport(accountId, NOW));
        assertEquals(DiagnosticFindingsVersionState.DRAFT, draft.getState());
    }

    @Test
    void draftingAnApprovedResultIsStateConflictNotServerError() {
        var repository = mock(DiagnosticReportJpaRepository.class);
        var service = new LaboratoryDraftServiceImpl(repository);
        var draft = newDraft(true);
        draft.approveLaboratoryReport(accountId, NOW);
        when(repository.findLaboratoryVersions(orderId)).thenReturn(List.of(draft));
        var configured = List.of(new LaboratoryResultValue("Glucose", "", "mmol/L", "3.9-6.1", "", null));
        var submitted = List.of(new LaboratoryResultValue("Glucose", "5.2", "mmol/L", "3.9-6.1", "", true));
        assertEquals(DiagnosticOperationOutcome.STATE_CONFLICT, assertThrows(DiagnosticOperationException.class,
                () -> service.initialize(orderId, visitId, sampleId, accountId, configured, NOW)).outcome());
        assertEquals(DiagnosticOperationOutcome.STATE_CONFLICT, assertThrows(DiagnosticOperationException.class,
                () -> service.save(orderId, visitId, sampleId, accountId, submitted, NOW)).outcome());
        assertEquals(DiagnosticFindingsVersionState.COMPLETED, draft.getState());
    }

    @Test
    void correctionCreatesNextApprovedVersionWithoutMutatingPriorVersion() {
        var repository = mock(DiagnosticReportJpaRepository.class);
        when(repository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        var service = new LaboratoryDraftServiceImpl(repository);
        var draft = newDraft(true);
        when(repository.findLaboratoryVersions(orderId)).thenReturn(List.of(draft));
        var corrected = List.of(new LaboratoryResultValue("Glucose", "5.4", "mmol/L", "3.9-6.1", "", false));
        assertEquals(DiagnosticOperationOutcome.STATE_CONFLICT, assertThrows(DiagnosticOperationException.class,
                () -> service.correct(orderId, accountId, "Sửa", corrected, NOW)).outcome());
        draft.approveLaboratoryReport(accountId, NOW);
        var correctionTime = NOW.plusSeconds(60);
        assertEquals(corrected, service.correct(orderId, accountId, "  Nhập nhầm  ", corrected, correctionTime));
        var saved = org.mockito.ArgumentCaptor.forClass(DiagnosticReportJpaEntity.class);
        verify(repository).saveAndFlush(saved.capture());
        assertEquals(2, saved.getValue().getVersionNumber());
        assertEquals("Nhập nhầm", saved.getValue().getCorrectionReason());
        assertEquals(corrected, saved.getValue().getLaboratoryValues());
        assertEquals(DiagnosticFindingsVersionState.COMPLETED, saved.getValue().getState());
        assertEquals(correctionTime, saved.getValue().getReleasedAt());
        assertNotEquals(draft.getId(), saved.getValue().getId());
        assertEquals("5.2", draft.getLaboratoryValues().getFirst().value());
    }

    @Test
    void issuedValuesFollowApprovalNotFile() {
        var repository = mock(DiagnosticReportJpaRepository.class);
        var service = new LaboratoryDraftServiceImpl(repository);
        var draft = newDraft(true);
        when(repository.findLaboratoryVersions(orderId)).thenReturn(List.of(draft));
        assertTrue(service.issued(orderId).isEmpty());
        draft.approveLaboratoryReport(accountId, NOW);
        assertEquals(1, service.issued(orderId).size());
    }
}
