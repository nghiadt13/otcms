package fu.fa26.sep490.g58.otcms_be.billing;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.billing.model.entity.InvoiceJpaEntity;
import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceRepository;
import fu.fa26.sep490.g58.otcms_be.billing.service.impl.PaymentNotificationRecordResolver;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientBillingProfileService;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class PaymentNotificationRecordResolverTest {
    private final InvoiceRepository invoices = mock(InvoiceRepository.class);
    private final AuthorizePatientBillingProfileService authorization = mock(AuthorizePatientBillingProfileService.class);
    private final PaymentNotificationRecordResolver resolver = new PaymentNotificationRecordResolver(invoices, authorization);
    private final UUID invoiceId = UUID.randomUUID();
    private final UUID profileId = UUID.randomUUID();
    private final AuthenticatedAccount patient = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.PATIENT, UUID.randomUUID());

    private void invoiceExists() {
        InvoiceJpaEntity invoice = mock(InvoiceJpaEntity.class);
        when(invoice.getPatientProfileId()).thenReturn(profileId);
        when(invoices.findById(invoiceId)).thenReturn(Optional.of(invoice));
    }

    @Test void patientWhoMaySeeTheProfileCanOpenTheInvoice() {
        invoiceExists();
        assertTrue(resolver.available(patient, invoiceId));
    }

    @Test void patientWithoutAccessToTheProfileCannot() {
        invoiceExists();
        doThrow(new PatientAuthorizationDeniedException()).when(authorization).authorize(any(), any());
        assertFalse(resolver.available(patient, invoiceId));
    }

    @Test void missingInvoiceAndStaffAreNotAvailable() {
        when(invoices.findById(invoiceId)).thenReturn(Optional.empty());
        assertFalse(resolver.available(patient, invoiceId));
        var admin = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.ADMIN, UUID.randomUUID());
        assertFalse(resolver.available(admin, invoiceId));
        verifyNoInteractions(authorization);
    }
}
