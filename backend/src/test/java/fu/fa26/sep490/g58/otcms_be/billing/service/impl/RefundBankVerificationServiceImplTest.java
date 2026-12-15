package fu.fa26.sep490.g58.otcms_be.billing.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.auth.model.entity.VerificationCodeJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailDeliveryService;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailOtpService;
import fu.fa26.sep490.g58.otcms_be.auth.service.MyAccountQueryService;
import fu.fa26.sep490.g58.otcms_be.billing.exception.BillingException;
import fu.fa26.sep490.g58.otcms_be.billing.repository.RefundBankVerificationRepository;
import fu.fa26.sep490.g58.otcms_be.config.AuthProperties;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

class RefundBankVerificationServiceImplTest {
    private static final Instant NOW = Instant.parse("2026-12-13T02:00:00Z");
    private final UUID account = UUID.randomUUID();
    private final RefundBankVerificationRepository codes = mock(RefundBankVerificationRepository.class);
    private final EmailOtpService otp = mock(EmailOtpService.class);
    private final EmailDeliveryService email = mock(EmailDeliveryService.class);
    private final MyAccountQueryService accounts = mock(MyAccountQueryService.class);
    private final AuthProperties auth = mock(AuthProperties.class);
    private final RefundBankVerificationServiceImpl service = new RefundBankVerificationServiceImpl(codes, accounts,
            otp, email, auth, Clock.fixed(NOW, ZoneOffset.UTC), mock(PlatformTransactionManager.class));

    @Test
    void rightCodeIsUsedOnce() {
        var row = current(0);
        when(otp.matches("123456", "hash")).thenReturn(true);

        service.consume(account, "123456");

        assertEquals(NOW, row.getConsumedAt());
    }

    @Test
    void wrongCodeIsCountedAndTheFifthLocksTheCode() {
        var row = current(4);

        assertEquals("REFUND_OTP_INVALID",
                assertThrows(BillingException.class, () -> service.consume(account, "000000")).code());

        assertEquals(5, row.getFailedAttempts());
        assertNotNull(row.getSupersededAt());
        assertNull(row.getConsumedAt());
    }

    @Test
    void expiredOrMissingCodeIsRefused() {
        var row = current(0);
        row.setExpiresAt(NOW);
        when(otp.matches(anyString(), anyString())).thenReturn(true);
        assertThrows(BillingException.class, () -> service.consume(account, "123456"));
        when(codes.findCurrentForUpdate(account)).thenReturn(Optional.empty());
        assertThrows(BillingException.class, () -> service.consume(account, "123456"));
        assertNull(row.getConsumedAt());
    }

    @Test
    void tooManyCodesInTheWindowSendsNoEmail() {
        when(accounts.find(account)).thenReturn(Optional.of(new MyAccountQueryService.MyAccountView(account, "PATIENT",
                "an@example.com", "An", null, null, null, null, false, "ACTIVE", java.util.List.of())));
        when(auth.resend()).thenReturn(new AuthProperties.RateLimit(3, 600));
        when(codes.countSince(eq(account), any())).thenReturn(3L);

        assertEquals("RATE_LIMIT_EXCEEDED",
                assertThrows(BillingException.class, () -> service.issue(account)).code());
        verify(email, never()).sendVerificationCode(any(), any(), any());
    }

    @Test
    void maskedAddressKeepsOnlyTheFirstLetterAndTheDomain() {
        assertEquals("a***@example.com", RefundBankVerificationServiceImpl.maskEmail("an@example.com"));
        assertEquals("***@example.com", RefundBankVerificationServiceImpl.maskEmail("a@example.com"));
    }

    @Test
    void issueSupersedesPendingCodeAndThrowsWhenEmailDeliveryFails() {
        UUID codeId = UUID.randomUUID();
        when(accounts.find(account)).thenReturn(Optional.of(new MyAccountQueryService.MyAccountView(account, "PATIENT",
                "an@example.com", "An", null, null, null, null, false, "ACTIVE", java.util.List.of())));
        when(auth.resend()).thenReturn(new AuthProperties.RateLimit(3, 600));
        when(codes.countSince(eq(account), any())).thenReturn(0L);
        when(otp.generate()).thenReturn("123456");
        when(otp.hash("DELIVERY_PENDING")).thenReturn("pending-hash");
        when(otp.expiresAt(NOW)).thenReturn(NOW.plusSeconds(300));
        when(codes.saveAndFlush(any(VerificationCodeJpaEntity.class))).thenAnswer(invocation -> {
            VerificationCodeJpaEntity entity = invocation.getArgument(0);
            if (entity.getId() == null) {
                entity.setId(codeId);
            }
            when(codes.findByIdForUpdate(codeId)).thenReturn(Optional.of(entity));
            return entity;
        });
        doThrow(new RuntimeException("SMTP down")).when(email).sendVerificationCode("an@example.com", "123456", account);

        assertEquals("EMAIL_DELIVERY_UNAVAILABLE",
                assertThrows(BillingException.class, () -> service.issue(account)).code());
        VerificationCodeJpaEntity saved = codes.findByIdForUpdate(codeId).orElseThrow();
        assertEquals(NOW, saved.getSupersededAt());
        verify(codes, never()).activateIfCurrent(any(), any(), any());
    }

    @Test
    void issueAndConsumeRejectNullAccountIdWithAccessDenied() {
        assertEquals("ACCESS_DENIED",
                assertThrows(BillingException.class, () -> service.issue(null)).code());
        assertEquals("ACCESS_DENIED",
                assertThrows(BillingException.class, () -> service.consume(null, "123456")).code());
        verifyNoInteractions(codes, accounts, otp, email);
    }

    private VerificationCodeJpaEntity current(int failedAttempts) {
        var row = new VerificationCodeJpaEntity();
        row.setAccountId(account);
        row.setCodeHash("hash");
        row.setFailedAttempts(failedAttempts);
        row.setCreatedAt(NOW.minusSeconds(60));
        row.setExpiresAt(NOW.plusSeconds(240));
        when(codes.findCurrentForUpdate(account)).thenReturn(Optional.of(row));
        return row;
    }
}
