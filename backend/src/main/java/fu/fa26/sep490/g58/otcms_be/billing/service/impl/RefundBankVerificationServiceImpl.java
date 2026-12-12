package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.VerificationCodeJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.VerificationPurpose;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailDeliveryService;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailOtpService;
import fu.fa26.sep490.g58.otcms_be.auth.service.MyAccountQueryService;
import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.repository.RefundBankVerificationRepository;
import fu.fa26.sep490.g58.otcms_be.billing.service.RefundBankVerificationService;
import fu.fa26.sep490.g58.otcms_be.config.AuthProperties;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Same OTP lifecycle as the dependent-add flow: the row is written first with a hash no code matches, the email is
 * sent outside any transaction, and only then is the real hash stored. Every step runs in its own short transaction
 * so a failed attempt is counted even when the caller's transaction rolls back.
 */
@Service
public class RefundBankVerificationServiceImpl implements RefundBankVerificationService {
    private final RefundBankVerificationRepository codes;
    private final MyAccountQueryService accounts;
    private final EmailOtpService otp;
    private final EmailDeliveryService email;
    private final AuthProperties auth;
    private final Clock clock;
    private final TransactionTemplate transactions;

    public RefundBankVerificationServiceImpl(RefundBankVerificationRepository codes, MyAccountQueryService accounts,
            EmailOtpService otp, EmailDeliveryService email, AuthProperties auth, Clock clock,
            PlatformTransactionManager transactionManager) {
        this.codes = codes; this.accounts = accounts; this.otp = otp; this.email = email; this.auth = auth;
        this.clock = clock;
        this.transactions = new TransactionTemplate(transactionManager);
        this.transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Override
    @Transactional(propagation = Propagation.NEVER)
    public String issue(UUID accountId) {
        if (accountId == null) throw new BillingException("ACCESS_DENIED");
        String recipient = accounts.find(accountId).map(MyAccountQueryService.MyAccountView::email)
                .filter(value -> value != null && !value.isBlank() && value.indexOf('@') > 0)
                .orElseThrow(() -> new BillingException("EMAIL_DELIVERY_UNAVAILABLE"));
        String code = otp.generate();
        UUID id = transactions.execute(status -> {
            Instant now = clock.instant();
            Instant since = now.minusSeconds(auth.resend().windowSeconds());
            if (codes.countSince(accountId, since) >= auth.resend().requests())
                throw new BillingException("RATE_LIMIT_EXCEEDED");
            codes.supersedeOpen(accountId, now);
            var row = new VerificationCodeJpaEntity();
            row.setPurpose(VerificationPurpose.REFUND_BANK);
            row.setAccountId(accountId);
            // A hash of a non-code matches no six-digit input; the real hash is set only after the email is sent.
            row.setCodeHash(otp.hash("DELIVERY_PENDING"));
            row.setExpiresAt(otp.expiresAt(now));
            row.setCreatedAt(now);
            return codes.saveAndFlush(row).getId();
        });
        try {
            email.sendVerificationCode(recipient, code, accountId);
        } catch (RuntimeException failure) {
            transactions.executeWithoutResult(status -> codes.findByIdForUpdate(id).ifPresent(row -> {
                row.setSupersededAt(clock.instant());
                codes.saveAndFlush(row);
            }));
            throw new BillingException("EMAIL_DELIVERY_UNAVAILABLE", failure);
        }
        transactions.executeWithoutResult(status -> {
            if (codes.activateIfCurrent(id, otp.hash(code), clock.instant()) != 1)
                throw new BillingException("REFUND_OTP_INVALID");
        });
        return maskEmail(recipient);
    }

    @Override
    public void consume(UUID accountId, String code) {
        if (accountId == null) throw new BillingException("ACCESS_DENIED");
        Boolean accepted = transactions.execute(status -> {
            var row = codes.findCurrentForUpdate(accountId).orElse(null);
            Instant now = clock.instant();
            if (row == null || !row.getExpiresAt().isAfter(now)
                    || row.getFailedAttempts() >= EmailOtpService.MAX_FAILED_ATTEMPTS) return false;
            if (code == null || !code.matches("[0-9]{6}") || !otp.matches(code, row.getCodeHash())) {
                row.setFailedAttempts(row.getFailedAttempts() + 1);
                if (row.getFailedAttempts() >= EmailOtpService.MAX_FAILED_ATTEMPTS) row.setSupersededAt(now);
                codes.saveAndFlush(row);
                return false;
            }
            row.setConsumedAt(now);
            codes.saveAndFlush(row);
            return true;
        });
        if (!Boolean.TRUE.equals(accepted)) throw new BillingException("REFUND_OTP_INVALID");
    }

    static String maskEmail(String address) {
        int at = address.lastIndexOf('@');
        String local = address.substring(0, at);
        String visible = local.length() <= 1 ? "" : local.substring(0, 1);
        return visible + "***" + address.substring(at);
    }
}
