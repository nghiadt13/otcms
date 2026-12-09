package fu.fa26.sep490.g58.otcms_be.clinical.integration.billing;

import fu.fa26.sep490.g58.otcms_be.billing.service.PaymentService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalOrderPaymentBillingPort;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class ClinicalOrderPaymentBillingAdapter implements ClinicalOrderPaymentBillingPort {
    private final PaymentService payments;

    public ClinicalOrderPaymentBillingAdapter(PaymentService payments) {
        this.payments = payments;
    }

    @Override
    public boolean cancelActiveVisitQrIfPresent(UUID visitId, AuthenticatedAccount actor) {
        return payments.cancelActiveClinicalVisitQrIfPresent(visitId, actor);
    }
}
