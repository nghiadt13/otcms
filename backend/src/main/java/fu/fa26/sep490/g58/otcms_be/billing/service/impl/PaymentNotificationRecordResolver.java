package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import fu.fa26.sep490.g58.otcms_be.billing.repository.InvoiceRepository;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationRelatedKind;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationRelatedRecordResolver;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientAuthorizationDeniedException;
import fu.fa26.sep490.g58.otcms_be.patient.service.AuthorizePatientBillingProfileService;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * A PAYMENT notification points at an invoice. The patient who may see that invoice's profile can open it (the same
 * check the billing screens use); the administrator and owner can open it from a refund-receipt notice.
 */
@Service
public class PaymentNotificationRecordResolver implements NotificationRelatedRecordResolver {
    private final InvoiceRepository invoices;
    private final AuthorizePatientBillingProfileService patientAuthorization;

    public PaymentNotificationRecordResolver(InvoiceRepository invoices,
            AuthorizePatientBillingProfileService patientAuthorization) {
        this.invoices = invoices;
        this.patientAuthorization = patientAuthorization;
    }

    @Override
    public NotificationRelatedKind kind() { return NotificationRelatedKind.PAYMENT; }

    @Override
    public boolean available(AuthenticatedAccount actor, UUID invoiceId) {
        if (actor == null) return false;
        // Administrators are told when a patient did not receive a refund transfer; they open the refund screen.
        if (actor.accountRole() == AccountRole.ADMIN || actor.accountRole() == AccountRole.OWNER) {
            return invoices.existsById(invoiceId);
        }
        if (actor.accountRole() != AccountRole.PATIENT) return false;
        return invoices.findById(invoiceId).map(invoice -> {
            try {
                patientAuthorization.authorize(actor.accountId(), invoice.getPatientProfileId());
                return true;
            } catch (PatientAuthorizationDeniedException denied) {
                return false;
            }
        }).orElse(false);
    }
}
