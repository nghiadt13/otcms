package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;
import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.model.entity.ServiceOrderJpaEntity;
import fu.fa26.sep490.g58.otcms_be.clinical.repository.ServiceOrderRepository;
import fu.fa26.sep490.g58.otcms_be.clinical.service.impl.LaboratoryCollectionServiceImpl;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.LaboratoryDraftService;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.LaboratorySampleService;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.GetClinicServiceCatalogService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ResultReviewQueueService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

/** CF-04 (NF-04): approving a laboratory result hands the round to the result-review queue, as the imaging module does. */
class LaboratoryCollectionServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-11-17T02:00:00Z");
    private final UUID orderId = UUID.randomUUID(), visitId = UUID.randomUUID(), room = UUID.randomUUID();
    private final UUID labAccount = UUID.randomUUID(), doctorProfile = UUID.randomUUID(), doctorAccount = UUID.randomUUID();
    private final ServiceOrderRepository orders = mock(ServiceOrderRepository.class);
    private final StaffRoomAssignmentQueryService assignments = mock(StaffRoomAssignmentQueryService.class);
    private final LaboratorySampleService samples = mock(LaboratorySampleService.class);
    private final LaboratoryDraftService drafts = mock(LaboratoryDraftService.class);
    private final DoctorProfileIdentityQueryService doctors = mock(DoctorProfileIdentityQueryService.class);
    private final NotificationPublisher notifications = mock(NotificationPublisher.class);
    private final ResultReviewQueueService review = mock(ResultReviewQueueService.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<ResultReviewQueueService> reviewPort = mock(ObjectProvider.class);
    private final AuthenticatedAccount lab = new AuthenticatedAccount(labAccount, AccountRole.LAB_TECHNICIAN, UUID.randomUUID());
    private final LaboratoryCollectionServiceImpl service = new LaboratoryCollectionServiceImpl(orders, assignments, samples,
            mock(CoordinationGuardService.class), mock(AuditLogWriter.class), Clock.fixed(NOW, ZoneOffset.UTC), drafts, doctors,
            notifications, mock(GetClinicServiceCatalogService.class), mock(PatientProfileDirectory.class), null, reviewPort);

    @BeforeEach
    void setUp() {
        doAnswer(invocation -> {
            Consumer<ResultReviewQueueService> consumer = invocation.getArgument(0);
            consumer.accept(review);
            return null;
        }).when(reviewPort).ifAvailable(any());
        var assignment = mock(ServiceOrderRepository.LaboratoryAssignmentRow.class);
        when(assignment.getRoomId()).thenReturn(room);
        when(assignment.getLabStatus()).thenReturn("COLLECTED");
        when(orders.findLaboratoryAssignment(orderId)).thenReturn(Optional.of(assignment));
        when(assignments.isLabTechnicianAssigned(labAccount, room, NOW)).thenReturn(true);
        when(samples.latest(orderId)).thenReturn(new LaboratorySampleService.Sample(UUID.randomUUID(), "LAB-1", 1, NOW));
        var order = mock(ServiceOrderJpaEntity.class);
        when(order.getRequestingDoctorId()).thenReturn(doctorProfile);
        when(order.getVisitId()).thenReturn(visitId);
        when(orders.findById(orderId)).thenReturn(Optional.of(order));
        when(doctors.findDoctorAccountId(doctorProfile)).thenReturn(Optional.of(doctorAccount));
    }

    @Test
    void approvingTheResultHandsTheRoundToTheResultReviewQueue() {
        when(orders.releaseLabResult(orderId, NOW)).thenReturn(1);

        service.approve(orderId, lab, true, false);

        verify(review).onOrderResultAvailable(orderId);
    }

    @Test
    void aResultThatWasNotReleasedDoesNotTouchTheResultReviewQueue() {
        when(orders.releaseLabResult(orderId, NOW)).thenReturn(0);

        assertEquals("MSG-42", assertThrows(ClinicalOperationException.class,
                () -> service.approve(orderId, lab, true, false)).code());
        verifyNoInteractions(review);
    }
}
