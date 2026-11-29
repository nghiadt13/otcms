package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.*;
import fu.fa26.sep490.g58.otcms_be.clinical.service.*;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.*;
import fu.fa26.sep490.g58.otcms_be.idempotency.service.IdempotencyService;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ServiceQueueService;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;

class ClinicalClosureCoordinationTest {
    final UUID visit = UUID.randomUUID(), patient = UUID.randomUUID(), doctor = UUID.randomUUID();
    final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    final VisitClinicalContextPort visits = mock(VisitClinicalContextPort.class);
    final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
    final ClinicalOrderingRoundRepository rounds = mock(ClinicalOrderingRoundRepository.class);
    final ClinicalExaminationRepository exams = mock(ClinicalExaminationRepository.class);
    final ClinicalDiagnosisRepository diagnoses = mock(ClinicalDiagnosisRepository.class);
    final ClinicalOrderPreparationService preparation = new ClinicalOrderPreparationService(visits, mock(ClinicServiceCatalogPort.class));
    @Test void orderCancellationAcquiresSharedGuardBeforeReadingOrders() {
        var ordering = new fu.fa26.sep490.g58.otcms_be.clinical.service.impl.ClinicalOrderingServiceImpl(
                mock(ClinicalOrderPreparationService.class), mock(ClinicalOrderingTransactionService.class), orders, rounds,
                Clock.systemUTC(), guard, mock(ClinicalOrderCancellationBillingPort.class),
                mock(ClinicalServiceOrderExecutionPort.class), new StaticListableBeanFactory().getBeanProvider(ServiceQueueService.class));
        doThrow(new IllegalStateException("guard unavailable")).when(guard).acquire();
        assertThrows(IllegalStateException.class, () -> ordering.cancel(UUID.randomUUID(), "Declined"));
        verifyNoInteractions(orders);
    }

    @Test void delayedOrderWriterRechecksClosedVisitAfterGuardBeforeAnyPersistence() {
        doAnswer(call -> { when(visits.getVisitContext(visit)).thenReturn(new VisitClinicalContextPort.ClinicalVisitContext(visit, patient, doctor, false)); return null; }).when(guard).acquire();
        var writer = new ClinicalOrderingTransactionService(orders, rounds, Clock.systemUTC(), guard, preparation, mock(IdempotencyService.class));
        assertEquals("MSG-42", assertThrows(ClinicalOperationException.class, () -> writer.createRound(visit, patient, doctor, List.of())).code());
        var sequence = inOrder(guard, visits); sequence.verify(guard).acquire(); sequence.verify(visits).getVisitContext(visit);
        verifyNoInteractions(orders, rounds);
    }
    @Test void guardFailurePreventsExaminationReadAndDowngrade() {
        doThrow(new IllegalStateException("guard unavailable")).when(guard).acquire();
        var writer = new ClinicalExaminationServiceImpl(visits, exams, diagnoses, Clock.systemUTC(), guard);
        assertThrows(IllegalStateException.class, () -> writer.saveDraft(command()));
        verifyNoInteractions(visits, exams, diagnoses);
    }
    @Test void closedVisitPreventsDraftDowngradeAfterGuard() {
        when(visits.getVisitContext(visit)).thenReturn(new VisitClinicalContextPort.ClinicalVisitContext(visit, patient, doctor, false));
        var writer = new ClinicalExaminationServiceImpl(visits, exams, diagnoses, Clock.systemUTC(), guard);
        assertEquals("MSG-42", assertThrows(ClinicalOperationException.class, () -> writer.saveDraft(command())).code());
        var sequence = inOrder(guard, visits); sequence.verify(guard).acquire(); sequence.verify(visits).getVisitContext(visit);
        verifyNoInteractions(exams, diagnoses);
    }
    @Test void uc38AcquiresGuardBeforeFirstVisitReadIncludingReplay() {
        var prep = mock(ClinicalOrderPreparationService.class);
        var tx = new ClinicalImagingRequestTransactionService(prep, mock(ClinicalOrderingTransactionService.class),
                orders, rounds, Clock.systemUTC(), guard, mock(fu.fa26.sep490.g58.otcms_be.clinical.service.VisitConclusionPort.class),
                mock(IdempotencyService.class));
        doThrow(new IllegalStateException("guard unavailable")).when(guard).acquire();
        var command = new ClinicalImagingRequestService.ImagingRequestCommand(visit, doctor, "key", List.of(), true);
        assertThrows(IllegalStateException.class, () -> tx.submit(command, "fingerprint"));
        assertThrows(IllegalStateException.class, () -> tx.recoverReplay(command, "fingerprint"));
        verifyNoInteractions(prep, orders, rounds);
    }
    ClinicalExaminationService.ExaminationCommand command() {
        return new ClinicalExaminationService.ExaminationCommand(visit, doctor, null, null, null, null, null, null, List.of(), null, null);
    }
}
