package fu.fa26.sep490.g58.otcms_be.auth.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.exception.PasswordRecoveryException;
import fu.fa26.sep490.g58.otcms_be.auth.model.dto.request.ChangePasswordRequest;
import fu.fa26.sep490.g58.otcms_be.auth.model.dto.request.ResetPasswordRequest;
import fu.fa26.sep490.g58.otcms_be.auth.model.dto.request.PatientOtpResetRequest;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.AccountJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.VerificationCodeJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountStatus;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.VerificationPurpose;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailDeliveryService;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailOtpService;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AccountRepository;
import fu.fa26.sep490.g58.otcms_be.auth.repository.VerificationCodeRepository;
import fu.fa26.sep490.g58.otcms_be.auth.service.AuthSessionService;
import fu.fa26.sep490.g58.otcms_be.auth.service.PasswordRecoveryService;
import fu.fa26.sep490.g58.otcms_be.config.AuthProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Deque;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class PasswordRecoveryServiceImpl implements PasswordRecoveryService {
    private final AccountRepository accounts;
    private final VerificationCodeRepository challenges;
    private final EmailDeliveryService email;
    private final PasswordEncoder encoder;
    private final AuthSessionService sessions;
    private final AuthProperties properties;
    private final SecureRandom random = new SecureRandom();
    private final Clock clock;
    private EmailOtpService otp = new EmailOtpServiceImpl();
    private final ConcurrentHashMap<String, Deque<Instant>> forgotAttemptsByIdentifier = new ConcurrentHashMap<>();

    @Autowired
    public PasswordRecoveryServiceImpl(AccountRepository accounts, VerificationCodeRepository challenges,
                                       EmailDeliveryService email, PasswordEncoder encoder,
                                       AuthSessionService sessions, AuthProperties properties, EmailOtpService otp) {
        this(accounts, challenges, email, encoder, sessions, properties, Clock.systemUTC());
        this.otp = otp;
    }

    public PasswordRecoveryServiceImpl(AccountRepository accounts, VerificationCodeRepository challenges,
                                       EmailDeliveryService email, PasswordEncoder encoder,
                                       AuthSessionService sessions, AuthProperties properties) {
        this(accounts, challenges, email, encoder, sessions, properties, Clock.systemUTC());
    }

    public PasswordRecoveryServiceImpl(AccountRepository accounts, VerificationCodeRepository challenges,
                                       EmailDeliveryService email, PasswordEncoder encoder,
                                       AuthSessionService sessions, AuthProperties properties, Clock clock) {
        this.accounts = accounts;
        this.challenges = challenges;
        this.email = email;
        this.encoder = encoder;
        this.sessions = sessions;
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    @Transactional(noRollbackFor = PasswordRecoveryException.class)
    public String forgot(String identifier, AccountType portal) {
        if (portal != AccountType.PATIENT) return GENERIC_MESSAGE;
        String normalized = normalize(identifier);
        Instant now = Instant.now(clock);
        AuthProperties.RateLimit limit = resendLimit();
        enforceIdentifierRateLimit(normalized, now, limit);
        AccountJpaEntity account = accounts.findByNormalizedEmail(normalized).orElse(null);
        if (account == null || !matchesPortal(account.getAccountType(), portal)
                || (account.getStatus() != AccountStatus.ACTIVE
                && account.getStatus() != AccountStatus.TEMPORARILY_LOCKED)
                || account.getPasswordHash() == null) {
            return GENERIC_MESSAGE;
        }

        account = accounts.findByIdForUpdate(account.getId()).orElse(null);
        if (account == null || account.getAccountType() != AccountType.PATIENT
                || (account.getStatus() != AccountStatus.ACTIVE && account.getStatus() != AccountStatus.TEMPORARILY_LOCKED)
                || account.getPasswordHash() == null) return GENERIC_MESSAGE;

        if (challenges.countByAccountIdAndPurposeAndCreatedAtAfter(account.getId(),
                VerificationPurpose.PASSWORD_RESET, now.minusSeconds(limit.windowSeconds())) >= limit.requests()) {
            throw new PasswordRecoveryException("RATE_LIMIT_EXCEEDED");
        }

        // Supersede the open code first: uk_verification_codes_account_current allows one open code per purpose.
        challenges.supersedeCurrent(account.getId(), VerificationPurpose.PASSWORD_RESET, now);
        String resetToken = otp.generate();
        VerificationCodeJpaEntity challenge = new VerificationCodeJpaEntity();
        challenge.setAccountId(account.getId());
        challenge.setPurpose(VerificationPurpose.PASSWORD_RESET);
        challenge.setCodeHash(otp.hash(resetToken));
        challenge.setFailedAttempts(0);
        challenge.setCreatedAt(now);
        challenge.setExpiresAt(otp.expiresAt(now));
        challenges.saveAndFlush(challenge);
        try {
            email.sendPasswordReset(normalized, resetToken, account.getId());
        } catch (RuntimeException ignored) {
            // Keep the outward response generic if delivery fails.
        }
        return GENERIC_MESSAGE;
    }

    @Override
    @Transactional(noRollbackFor = PasswordRecoveryException.class)
    public void reset(ResetPasswordRequest request, AccountType portal) {
        if (request == null || portal == null || !PasswordPolicy.isValid(request.newPassword())) {
            throw new PasswordRecoveryException("VALIDATION_FAILED");
        }
        if (request.token() == null || request.token().isBlank()) {
            throw new PasswordRecoveryException("PASSWORD_RESET_TOKEN_INVALID");
        }
        String tokenHash = hash(request.token());
        // Match reissue's account -> challenge order and read supersession after acquiring the account lock.
        UUID accountId = challenges.findAccountIdByCodeHash(tokenHash, VerificationPurpose.PASSWORD_RESET)
                .orElseThrow(() -> new PasswordRecoveryException("PASSWORD_RESET_TOKEN_INVALID"));
        AccountJpaEntity account = accounts.findByIdForUpdate(accountId)
                .orElseThrow(() -> new PasswordRecoveryException("PASSWORD_RESET_TOKEN_INVALID"));
        VerificationCodeJpaEntity challenge = challenges.findByCodeHashForUpdate(tokenHash, VerificationPurpose.PASSWORD_RESET)
                .orElseThrow(() -> new PasswordRecoveryException("PASSWORD_RESET_TOKEN_INVALID"));
        Instant now = Instant.now(clock);
        if (challenge.getConsumedAt() != null || challenge.getSupersededAt() != null
                || challenge.getExpiresAt().isBefore(now) || challenge.getFailedAttempts() >= 5
                || !matchesPortal(account.getAccountType(), portal) || account.getPasswordHash() == null
                || (account.getStatus() != AccountStatus.ACTIVE
                && account.getStatus() != AccountStatus.TEMPORARILY_LOCKED)) {
            challenge.setFailedAttempts(challenge.getFailedAttempts() + 1);
            challenges.save(challenge);
            throw new PasswordRecoveryException("PASSWORD_RESET_TOKEN_INVALID");
        }
        if (encoder.matches(request.newPassword(), account.getPasswordHash())) {
            throw new PasswordRecoveryException("PASSWORD_REUSE_NOT_ALLOWED");
        }

        challenge.setConsumedAt(now);
        account.setPasswordHash(encoder.encode(request.newPassword()));
        account.setFailedCredentialCount(0);
        account.setLockedUntil(null);
        account.setStatus(AccountStatus.ACTIVE);
        account.setUpdatedAt(now);
        challenges.save(challenge);
        accounts.save(account);
        sessions.revokeAll(account.getId());
    }

    @Override
    @Transactional(noRollbackFor = PasswordRecoveryException.class)
    public void resetPatientOtp(PatientOtpResetRequest request) {
        if (request == null) throw new PasswordRecoveryException("MSG-77");
        if (!PasswordPolicy.isValid(request.newPassword())) throw new PasswordRecoveryException("VALIDATION_FAILED");
        AccountJpaEntity found = accounts.findByNormalizedEmail(normalize(request.email()))
                .filter(a -> a.getAccountType() == AccountType.PATIENT)
                .orElseThrow(() -> new PasswordRecoveryException("MSG-77"));
        AccountJpaEntity account = accounts.findByIdForUpdate(found.getId())
                .orElseThrow(() -> new PasswordRecoveryException("MSG-77"));
        VerificationCodeJpaEntity challenge = challenges.findCurrentForUpdate(account.getId(), VerificationPurpose.PASSWORD_RESET)
                .orElseThrow(() -> new PasswordRecoveryException("MSG-77"));
        Instant now = Instant.now(clock);
        if ((account.getStatus() != AccountStatus.ACTIVE && account.getStatus() != AccountStatus.TEMPORARILY_LOCKED)
                || account.getPasswordHash() == null || challenge.getConsumedAt() != null || challenge.getSupersededAt() != null
                || !challenge.getExpiresAt().isAfter(now)
                || challenge.getFailedAttempts() >= 5 || !otp.matches(request.otp(), challenge.getCodeHash())) {
            if (challenge.getExpiresAt().isAfter(now) && challenge.getFailedAttempts() < 5) {
                challenge.setFailedAttempts(challenge.getFailedAttempts() + 1);
                if (challenge.getFailedAttempts() >= 5) challenge.setSupersededAt(now);
            }
            throw new PasswordRecoveryException("MSG-77");
        }
        challenge.setConsumedAt(now);
        account.setPasswordHash(encoder.encode(request.newPassword()));
        account.setFailedCredentialCount(0);
        account.setLockedUntil(null);
        account.setStatus(AccountStatus.ACTIVE);
        account.setUpdatedAt(now);
        challenges.save(challenge);
        accounts.save(account);
        sessions.revokeAll(account.getId());
    }

    @Override
    @Transactional
    public void change(UUID accountId, ChangePasswordRequest request) {
        if (request == null || !PasswordPolicy.isValid(request.newPassword())) {
            throw new PasswordRecoveryException("VALIDATION_FAILED");
        }
        if (accountId == null) {
            throw new PasswordRecoveryException("AUTHENTICATION_FAILED");
        }
        AccountJpaEntity account = accounts.findByIdForUpdate(accountId)
                .orElseThrow(() -> new PasswordRecoveryException("AUTHENTICATION_FAILED"));
        if (account.getStatus() != AccountStatus.ACTIVE || account.getPasswordHash() == null
                || request.currentPassword() == null
                || !currentPasswordMatches(request.currentPassword(), account.getPasswordHash())) {
            throw new PasswordRecoveryException("CURRENT_PASSWORD_INVALID");
        }
        if (encoder.matches(request.newPassword(), account.getPasswordHash())) {
            throw new PasswordRecoveryException("PASSWORD_REUSE_NOT_ALLOWED");
        }

        account.setPasswordHash(encoder.encode(request.newPassword()));
        account.setUpdatedAt(Instant.now(clock));
        account.setMustChangePassword(false);
        accounts.save(account);
        challenges.supersedeCurrent(accountId, VerificationPurpose.PASSWORD_RESET, Instant.now(clock));
        sessions.revokeAll(account.getId());
    }

    /** BCrypt throws IllegalArgumentException for a password over 72 bytes; such input cannot be the current password. */
    private boolean currentPasswordMatches(String raw, String hash) {
        try {
            return encoder.matches(raw, hash);
        } catch (IllegalArgumentException tooLong) {
            return false;
        }
    }

    private String token() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private boolean matchesPortal(AccountType accountType, AccountType portal) {
        return portal.isStaff() ? accountType.isStaff() : accountType == portal;
    }

    public static String hash(String value) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private AuthProperties.RateLimit resendLimit() {
        return properties != null && properties.resend() != null
                ? properties.resend() : new AuthProperties.RateLimit(3, 3600);
    }

    private void enforceIdentifierRateLimit(String normalizedEmail, Instant now, AuthProperties.RateLimit limit) {
        if (forgotAttemptsByIdentifier.size() > 10_000) {
            forgotAttemptsByIdentifier.clear();
        }
        Instant cutoff = now.minusSeconds(limit.windowSeconds());
        Deque<Instant> timestamps = forgotAttemptsByIdentifier.computeIfAbsent(normalizedEmail, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && !timestamps.peekFirst().isAfter(cutoff)) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= limit.requests()) {
                throw new PasswordRecoveryException("RATE_LIMIT_EXCEEDED");
            }
            timestamps.addLast(now);
        }
    }

    private static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
}
