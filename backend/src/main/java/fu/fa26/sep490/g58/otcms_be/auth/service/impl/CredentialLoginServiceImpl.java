package fu.fa26.sep490.g58.otcms_be.auth.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.exception.CredentialLoginException;
import fu.fa26.sep490.g58.otcms_be.auth.model.dto.response.CredentialLoginResponse;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.AccountJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountStatus;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AccountRepository;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AuthConcurrencyRepository;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.audit.repository.AuditLogRepository;
import fu.fa26.sep490.g58.otcms_be.auth.service.CredentialLoginService;
import fu.fa26.sep490.g58.otcms_be.auth.validation.TextSafety;
import fu.fa26.sep490.g58.otcms_be.config.AuthProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;

@Service
public class CredentialLoginServiceImpl implements CredentialLoginService {
    private final AccountRepository accounts;
    private final AuditLogWriter auditWriter;
    private final AuditLogRepository auditLogs;
    private final PasswordEncoder encoder;
    private final AuthProperties properties;
    private final AuthConcurrencyRepository concurrency;
    private final Clock clock;

    @Autowired
    public CredentialLoginServiceImpl(AccountRepository accounts, AuditLogWriter auditWriter,
                                      AuditLogRepository auditLogs, PasswordEncoder encoder,
                                      AuthProperties properties, AuthConcurrencyRepository concurrency) {
        this(accounts, auditWriter, auditLogs, encoder, properties, concurrency, Clock.systemUTC());
    }

    public CredentialLoginServiceImpl(AccountRepository accounts, AuditLogWriter auditWriter,
                                      AuditLogRepository auditLogs, PasswordEncoder encoder,
                                      AuthProperties properties, AuthConcurrencyRepository concurrency,
                                      Clock clock) {
        this.accounts = accounts;
        this.auditWriter = auditWriter;
        this.auditLogs = auditLogs;
        this.encoder = encoder;
        this.properties = properties;
        this.concurrency = concurrency;
        this.clock = clock;
    }

    @Override
    @Transactional(noRollbackFor = CredentialLoginException.class)
    public CredentialLoginResponse login(String email, String password, AccountType portal, String ip) {
        return loginMatching(email, password, type -> type == portal, portal.name(), ip);
    }

    @Override
    @Transactional(noRollbackFor = CredentialLoginException.class)
    public CredentialLoginResponse loginStaff(String identifier, String password, String ip) {
        // A single authentication attempt preserves IP -> account lock order and audit/counter semantics.
        return authenticate(identifier, password, AccountType::isStaff, "STAFF", ip, () -> {
            AccountJpaEntity account = identifier == null ? null : accounts.findByUsername(identifier).orElse(null);
            if (account != null) return account;
            return identifier != null && identifier.contains("@")
                    ? accounts.findByNormalizedEmail(normalize(identifier)).orElse(null) : null;
        });
    }

    @Override
    @Transactional(noRollbackFor = CredentialLoginException.class)
    public CredentialLoginResponse loginAdministrator(String username, String password, String ip) {
        Predicate<AccountType> administrative = type -> type == AccountType.ADMIN || type == AccountType.OWNER;
        // Legacy Administrator/Owner accounts have no username (V032) and still sign in by email.
        if (username != null && username.contains("@")) {
            return loginMatching(username, password, administrative, "STAFF", ip);
        }
        return authenticate(username, password, administrative, "STAFF", ip,
                () -> username == null ? null : accounts.findByUsername(username).orElse(null));
    }

    private CredentialLoginResponse loginMatching(String email, String password,
                                                  Predicate<AccountType> portalMatches,
                                                  String portal, String ip) {
        String normalizedEmail = normalize(email);
        return authenticate(normalizedEmail, password, portalMatches, portal, ip,
                () -> accounts.findByNormalizedEmail(normalizedEmail).orElse(null));
    }

    private CredentialLoginResponse authenticate(String identifier, String password,
            Predicate<AccountType> portalMatches, String portal, String ip, Supplier<AccountJpaEntity> lookup) {
        Instant now = Instant.now(clock);
        enforceIpRate(ip);

        // U+0000 cannot be stored or compared by PostgreSQL; such an identifier simply never matches an account.
        AccountJpaEntity account = TextSafety.hasNul(identifier) ? null : lookup.get();
        boolean matchingPortal = account != null && portalMatches.test(account.getAccountType());
        boolean canCheckPassword = matchingPortal && usable(account, now)
                && account.getPasswordHash() != null && password != null;
        if (!canCheckPassword || !passwordMatches(password, account.getPasswordHash())) {
            if (matchingPortal) {
                fail(account, now);
            }
            audit(account, account == null ? identifier : null,
                    "LOGIN_" + portal, "AUTHENTICATION_FAILED");
            String code = "AUTHENTICATION_FAILED";
            if (account == null && identifier != null && !identifier.isBlank() && !TextSafety.hasNul(identifier)) {
                code = "LOGIN_ACCOUNT_NOT_FOUND";
            } else if (canCheckPassword) {
                code = "LOGIN_WRONG_PASSWORD";
            } else if (matchingPortal && account.getStatus() == AccountStatus.TEMPORARILY_LOCKED) {
                code = "LOGIN_ACCOUNT_LOCKED";
            }
            throw new CredentialLoginException(code);
        }

        account.setFailedCredentialCount(0);
        account.setLockedUntil(null);
        account.setUpdatedAt(now);
        accounts.save(account);
        audit(account, null, "LOGIN_" + portal, "SUCCESS");
        return new CredentialLoginResponse(account.getId(), account.getAccountType().name());
    }

    /** BCrypt rejects a password over 72 bytes with IllegalArgumentException; such input simply cannot match. */
    private boolean passwordMatches(String password, String hash) {
        try {
            return encoder.matches(password, hash);
        } catch (IllegalArgumentException tooLong) {
            return false;
        }
    }

    private boolean usable(AccountJpaEntity account, Instant now) {
        if (account.getStatus() == AccountStatus.ACTIVE) {
            return true;
        }
        if (account.getStatus() == AccountStatus.TEMPORARILY_LOCKED
                && account.getLockedUntil() != null
                && !now.isBefore(account.getLockedUntil())) {
            account.setStatus(AccountStatus.ACTIVE);
            account.setFailedCredentialCount(0);
            account.setLockedUntil(null);
            return true;
        }
        return false;
    }

    private void fail(AccountJpaEntity account, Instant now) {
        if (account.getStatus() != AccountStatus.ACTIVE) {
            return;
        }
        int failedAttempts = account.getFailedCredentialCount() + 1;
        account.setFailedCredentialCount(failedAttempts);
        if (failedAttempts >= properties.credentialFailure().requests()) {
            account.setStatus(AccountStatus.TEMPORARILY_LOCKED);
            account.setLockedUntil(now.plusSeconds(properties.credentialFailure().windowSeconds()));
        }
        account.setUpdatedAt(now);
        accounts.save(account);
    }

    private void audit(AccountJpaEntity account, String identifier, String method, String outcome) {
        write(method, outcome, account == null ? null : account.getId(),
                account == null ? hmac(identifier) : null);
    }

    /** Auth evidence is never shown in the activity log; written in the login transaction. */
    private void write(String action, String outcome, UUID accountId, String identifierHmac) {
        auditWriter.record(AuditEntry.builder("auth_audits", "AUTH", action, "AUTH")
                .entityId(accountId).visibleInActivityLog(false).identifierHmac(identifierHmac)
                .outcome(outcome).occurredAt(Instant.now(clock)).metadata(Map.of("durationMs", 0)).build());
    }

    private void enforceIpRate(String ip) {
        String key = ip == null ? "unknown" : ip.trim();
        String identifierHash = hmac(key);
        concurrency.lock("login-ip:" + identifierHash);
        Instant since = Instant.now(clock).minusSeconds(properties.login().windowSeconds());
        if (auditLogs.countBySourceAndActionAndOutcomeAndIdentifierHmacAndOccurredAtAfter(
                "auth_audits", "LOGIN_IP", "ATTEMPT", identifierHash, since) >= properties.login().requests()) {
            throw new CredentialLoginException("RATE_LIMIT_EXCEEDED");
        }

        write("LOGIN_IP", "ATTEMPT", null, identifierHash);
    }

    private String hmac(String value) {
        String secret = properties.rateLimitHmacSecret();
        if (secret == null || secret.isBlank()) {
            throw new CredentialLoginException("RATE_LIMIT_UNAVAILABLE");
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String input = value == null ? "" : value;
            return HexFormat.of().formatHex(mac.doFinal(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new CredentialLoginException("RATE_LIMIT_UNAVAILABLE");
        }
    }

    private static String normalize(String value) {
        return value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
    }
}
