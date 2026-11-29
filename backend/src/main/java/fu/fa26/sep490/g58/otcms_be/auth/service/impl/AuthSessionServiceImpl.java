package fu.fa26.sep490.g58.otcms_be.auth.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.exception.SessionException;
import fu.fa26.sep490.g58.otcms_be.auth.model.dto.response.SessionTokenResponse;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.AccountJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.AuthSessionJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountStatus;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AccountRepository;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AuthConcurrencyRepository;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AuthSessionRepository;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AuthSessionService;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthSessionServiceImpl implements AuthSessionService {
    // R4-07: two browser tabs can present the same refresh token at the same moment, so the losing request arrives
    // just after the winner rotated it. Within this window only that request fails; the family is not revoked.
    // Reuse of a token rotated earlier still revokes the whole family (TOKEN_REUSE).
    private static final Duration ROTATION_REUSE_GRACE = Duration.ofSeconds(30);

    private final AuthSessionRepository sessions;
    private final AccountRepository accounts;
    private final JwtTokenService jwt;
    private final SessionSecurityProperties properties;
    private final AuthConcurrencyRepository concurrency;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    @Autowired
    public AuthSessionServiceImpl(AuthSessionRepository sessions, AccountRepository accounts, JwtTokenService jwt,
                                  SessionSecurityProperties properties, AuthConcurrencyRepository concurrency) {
        this(sessions, accounts, jwt, properties, concurrency, Clock.systemUTC());
    }

    AuthSessionServiceImpl(AuthSessionRepository sessions, AccountRepository accounts, JwtTokenService jwt,
                           SessionSecurityProperties properties, AuthConcurrencyRepository concurrency, Clock clock) {
        this.sessions = sessions;
        this.accounts = accounts;
        this.jwt = jwt;
        this.properties = properties;
        this.concurrency = concurrency;
        this.clock = clock;
    }

    /** Không dựa vào default của interface: gọi nội bộ qua `this` sẽ không có transaction. */
    @Override
    @Transactional
    public IssuedSession create(UUID accountId, String clientIp, String userAgent) {
        return create(accountId, clientIp, userAgent, true);
    }

    @Override
    @Transactional
    public IssuedSession create(UUID accountId, String clientIp, String userAgent, boolean rememberMe) {
        AccountJpaEntity account = accounts.findByIdForUpdate(accountId)
                .orElseThrow(() -> new SessionException("AUTHENTICATION_FAILED"));
        if (account.getStatus() != AccountStatus.ACTIVE) {
            throw new SessionException("AUTHENTICATION_FAILED");
        }
        return createForAccount(account, clientIp, userAgent, rememberMe);
    }

    private IssuedSession createForAccount(AccountJpaEntity account, String clientIp, String userAgent,
            boolean rememberMe) {
        lockAccount(account.getId());
        Instant now = Instant.now(clock);
        var active = sessions.findAllByAccountIdAndRevokedAtIsNullOrderByCreatedAtAscIdAsc(account.getId());
        for (int i = 0; i <= active.size() - 5; i++) {
            revoke(active.get(i), now, "SESSION_LIMIT");
        }

        String refreshToken = randomToken();
        AuthSessionJpaEntity session = new AuthSessionJpaEntity();
        session.setAccount(account);
        session.setTokenFamilyId(UUID.randomUUID());
        session.setRefreshTokenHash(hash(refreshToken));
        session.setCreatedAt(now);
        session.setExpiresAt(now.plusSeconds(properties.refreshTokenSeconds()));
        session.setClientIp(clientIp);
        session.setUserAgent(truncate(userAgent, 512));
        session.setRememberMe(rememberMe);
        sessions.saveAndFlush(session);
        return issued(session, refreshToken);
    }

    @Override
    @Transactional(noRollbackFor = SessionException.class)
    public IssuedSession rotate(String refreshToken) {
        Instant now = Instant.now(clock);
        String hashedToken = hashRequired(refreshToken);
        // Match management's account -> session lock order; never hydrate the session before this lock.
        UUID accountId = sessions.findAccountIdByRefreshTokenHash(hashedToken)
                .orElseThrow(() -> new SessionException("AUTHENTICATION_FAILED"));
        accounts.findByIdForUpdate(accountId)
                .orElseThrow(() -> new SessionException("AUTHENTICATION_FAILED"));
        AuthSessionJpaEntity previous = sessions.findByRefreshTokenHashForUpdate(hashedToken)
                .orElseThrow(() -> new SessionException("AUTHENTICATION_FAILED"));
        if (previous.getRevokedAt() != null) {
            if (!wasRotatedWithinGrace(previous, now)) {
                revokeFamily(previous.getTokenFamilyId(), now, "TOKEN_REUSE");
            }
            throw new SessionException("AUTHENTICATION_FAILED");
        }
        if (!previous.getExpiresAt().isAfter(now)
                || previous.getAccount().getStatus() != AccountStatus.ACTIVE) {
            revoke(previous, now, "INVALID_REFRESH");
            throw new SessionException("AUTHENTICATION_FAILED");
        }

        if (previous.getAccount().isMustChangePassword()) {
            throw new SessionException("PASSWORD_CHANGE_REQUIRED");
        }
        revoke(previous, now, "ROTATED");
        String nextRefreshToken = randomToken();
        AuthSessionJpaEntity next = new AuthSessionJpaEntity();
        next.setAccount(previous.getAccount());
        next.setTokenFamilyId(previous.getTokenFamilyId());
        next.setRefreshTokenHash(hash(nextRefreshToken));
        next.setCreatedAt(now);
        next.setExpiresAt(now.plusSeconds(properties.refreshTokenSeconds()));
        next.setLastRotatedAt(now);
        next.setClientIp(previous.getClientIp());
        next.setUserAgent(previous.getUserAgent());
        next.setRememberMe(previous.isRememberMe());
        sessions.saveAndFlush(next);
        return issued(next, nextRefreshToken);
    }

    @Override
    @Transactional
    public void logout(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return;
        }
        sessions.findByRefreshTokenHashForUpdate(hash(refreshToken))
                .ifPresent(session -> revoke(session, Instant.now(clock), "LOGOUT"));
    }

    @Override
    @Transactional
    public void revokeAll(UUID accountId) {
        revokeAll(accountId, "PASSWORD_CHANGED");
    }

    @Override
    @Transactional
    public void revokeAll(UUID accountId, String reason) {
        accounts.findByIdForUpdate(accountId)
                .orElseThrow(() -> new SessionException("AUTHENTICATION_FAILED"));
        lockAccount(accountId);
        sessions.findAllByAccountIdAndRevokedAtIsNullOrderByCreatedAtAscIdAsc(accountId)
                .forEach(session -> revoke(session, Instant.now(clock), reason));
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AccountType> accountTypeForRefresh(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return Optional.empty();
        }
        return sessions.findAccountTypeByRefreshTokenHash(hash(refreshToken));
    }

    private IssuedSession issued(AuthSessionJpaEntity session, String refreshToken) {
        AccountJpaEntity account = session.getAccount();
        SessionTokenResponse body = new SessionTokenResponse(
                jwt.issue(account.getId(), account.getAccountType(), session.getId()),
                "Bearer",
                properties.accessTokenSeconds(),
                account.getId(),
                account.getAccountType().name(), account.isMustChangePassword());
        return new IssuedSession(body, refreshToken, session.isRememberMe());
    }

    private void lockAccount(UUID accountId) {
        concurrency.lock("auth-session:" + accountId);
    }

    /** R4-07: a token rotated (not logged out or revoked otherwise) less than {@link #ROTATION_REUSE_GRACE} ago. */
    private static boolean wasRotatedWithinGrace(AuthSessionJpaEntity session, Instant now) {
        return "ROTATED".equals(session.getRevokeReason())
                && now.isBefore(session.getRevokedAt().plus(ROTATION_REUSE_GRACE));
    }

    private void revokeFamily(UUID familyId, Instant now, String reason) {
        for (AuthSessionJpaEntity session : sessions.findAllByTokenFamilyIdAndRevokedAtIsNull(
                familyId, PageRequest.of(0, 1000))) {
            revoke(session, now, reason);
        }
    }

    private void revoke(AuthSessionJpaEntity session, Instant now, String reason) {
        if (session.getRevokedAt() == null) {
            session.setRevokedAt(now);
            session.setRevokeReason(reason);
            sessions.save(session);
        }
    }

    private String randomToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String hashRequired(String token) {
        if (token == null || token.isBlank()) {
            throw new SessionException("AUTHENTICATION_FAILED");
        }
        return hash(token);
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static String truncate(String value, int maxLength) {
        return value == null ? null : value.substring(0, Math.min(value.length(), maxLength));
    }
}
