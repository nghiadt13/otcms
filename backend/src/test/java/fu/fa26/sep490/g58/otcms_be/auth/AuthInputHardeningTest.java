package fu.fa26.sep490.g58.otcms_be.auth;

import fu.fa26.sep490.g58.otcms_be.auth.controller.MyAccountController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.OwnerAdministratorController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.PasswordRecoveryController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.PatientAccountAdminController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.PatientLoginController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.PatientRegistrationController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.StaffAccountAdminController;
import fu.fa26.sep490.g58.otcms_be.auth.controller.StaffLoginController;
import fu.fa26.sep490.g58.otcms_be.auth.exception.AdministratorAccountException;
import fu.fa26.sep490.g58.otcms_be.auth.exception.AuthExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.auth.exception.AuthInputExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.auth.exception.CredentialLoginException;
import fu.fa26.sep490.g58.otcms_be.auth.exception.MyAccountApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.auth.exception.StaffAccountAdminApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.AccountJpaEntity;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountStatus;
import fu.fa26.sep490.g58.otcms_be.auth.model.entity.enums.AccountType;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AccountRepository;
import fu.fa26.sep490.g58.otcms_be.auth.mapper.AdministratorAccountMapper;
import fu.fa26.sep490.g58.otcms_be.auth.repository.AuthConcurrencyRepository;
import fu.fa26.sep490.g58.otcms_be.auth.repository.VerificationCodeRepository;
import fu.fa26.sep490.g58.otcms_be.auth.security.StaffNetworkPolicy;
import fu.fa26.sep490.g58.otcms_be.auth.service.AuthSessionService;
import fu.fa26.sep490.g58.otcms_be.auth.service.CredentialLoginService;
import fu.fa26.sep490.g58.otcms_be.auth.service.EmailChangeService;
import fu.fa26.sep490.g58.otcms_be.auth.service.MyAccountService;
import fu.fa26.sep490.g58.otcms_be.auth.service.OwnerAdministratorService;
import fu.fa26.sep490.g58.otcms_be.auth.service.PasswordRecoveryService;
import fu.fa26.sep490.g58.otcms_be.auth.service.PatientAccountAdminService;
import fu.fa26.sep490.g58.otcms_be.auth.service.RegistrationService;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountAdminService;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAuthenticationService;
import fu.fa26.sep490.g58.otcms_be.auth.service.impl.AdministratorPasswordIssuer;
import fu.fa26.sep490.g58.otcms_be.auth.service.impl.CredentialLoginServiceImpl;
import fu.fa26.sep490.g58.otcms_be.auth.service.impl.EmailOtpServiceImpl;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.audit.repository.AuditLogRepository;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.config.AuthProperties;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import jakarta.validation.ConstraintViolationException;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Hostile-input checks for the auth controllers (login, registration, password recovery, account management):
 * broken JSON, wrong types, missing fields, 100 000-character strings, unknown enums and UUIDs must answer 400 with
 * the module error body and never reach the service or end in a 5xx.
 */
class AuthInputHardeningTest {
    private static final String BIG = "a".repeat(100_000);
    private final PasswordRecoveryService recovery = mock(PasswordRecoveryService.class);
    private final RegistrationService registration = mock(RegistrationService.class);
    private final OwnerAdministratorService owner = mock(OwnerAdministratorService.class);
    private final PatientAccountAdminService patients = mock(PatientAccountAdminService.class);
    private final StaffAccountAdminService staffAccounts = mock(StaffAccountAdminService.class);
    private final MyAccountService myAccount = mock(MyAccountService.class);
    private final EmailChangeService emails = mock(EmailChangeService.class);
    private final CredentialLoginService credentials = mock(CredentialLoginService.class);
    private final StaffAuthenticationService staffLogin = mock(StaffAuthenticationService.class);
    private MockMvc mvc;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.standaloneSetup(
                        new PatientLoginController(credentials, mock(StaffNetworkPolicy.class),
                                mock(AuthSessionService.class), mock(SessionSecurityProperties.class)),
                        new StaffLoginController(staffLogin, mock(StaffNetworkPolicy.class),
                                mock(SessionSecurityProperties.class)),
                        new PatientRegistrationController(registration),
                        new PasswordRecoveryController(recovery),
                        new OwnerAdministratorController(owner),
                        new PatientAccountAdminController(patients),
                        new StaffAccountAdminController(staffAccounts),
                        new MyAccountController(myAccount, emails))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new MyAccountApiExceptionHandler(), new StaffAccountAdminApiExceptionHandler(),
                        new AuthInputExceptionHandler(), new AuthExceptionHandler())
                .addFilters(new CorrelationIdFilter()).build();
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType("application/json").content(body);
    }

    private void rejected(MockHttpServletRequestBuilder request, String code) throws Exception {
        mvc.perform(request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value(code));
    }

    @Test void loginEndpointsRejectHostileBodies() throws Exception {
        String[] bodies = {"{", "[]", "", "{}", "{\"email\":{\"x\":1},\"password\":{\"y\":1}}",
                "{\"email\":\"" + BIG + "\",\"password\":\"x\"}",
                "{\"email\":\"a@example.com\",\"password\":\"" + BIG + "\"}",
                "{\"username\":\"" + BIG + "\",\"password\":\"x\"}"};
        for (String path : new String[]{"/api/auth/patient/login", "/api/auth/staff/login",
                "/api/auth/staff/administrator/login"})
            for (String body : bodies) rejected(json(post(path), body), "VALIDATION_FAILED");
        verifyNoInteractions(credentials, staffLogin);
    }

    @Test void registrationEndpointsRejectHostileBodies() throws Exception {
        String good = "\"email\":\"a@example.com\",\"password\":\"Abcdef12\",\"confirmPassword\":\"Abcdef12\"";
        String[] registerBodies = {"{", "[]", "{}",
                "{\"fullName\":\"" + BIG + "\"," + good + ",\"patientConsent\":true}",
                "{\"fullName\":\"An\",\"email\":\"" + BIG + "\",\"password\":\"Abcdef12\","
                        + "\"confirmPassword\":\"Abcdef12\",\"patientConsent\":true}",
                "{\"fullName\":\"An\",\"email\":\"a@example.com\",\"password\":\"" + BIG + "\","
                        + "\"confirmPassword\":\"Abcdef12\",\"patientConsent\":true}",
                "{\"fullName\":\"An\"," + good + ",\"patientConsent\":\"maybe\"}",
                "{\"fullName\":{\"x\":1}," + good + ",\"patientConsent\":true}"};
        for (String body : registerBodies) rejected(json(post("/api/auth/patient/register"), body), "VALIDATION_FAILED");
        for (String body : new String[]{"{", "{}", "{\"email\":\"a@example.com\",\"otp\":\"12\"}",
                "{\"email\":\"" + BIG + "\",\"otp\":\"123456\"}",
                "{\"email\":\"a@example.com\",\"otp\":\"" + BIG + "\"}"})
            rejected(json(post("/api/auth/patient/verify-email"), body), "VALIDATION_FAILED");
        for (String body : new String[]{"{", "{}", "{\"email\":\"" + BIG + "\"}", "{\"email\":[\"a@example.com\"]}"})
            rejected(json(post("/api/auth/patient/resend-otp"), body), "VALIDATION_FAILED");
        verifyNoInteractions(registration);
    }

    @Test void passwordRecoveryEndpointsRejectHostileBodiesWithMsg08() throws Exception {
        for (String body : new String[]{"{", "{}", "{\"email\":\"" + BIG + "\"}", "{\"email\":{\"x\":1}}"})
            rejected(json(post("/api/auth/patient/forgot-password"), body), "MSG-08");
        for (String body : new String[]{"{", "{}",
                "{\"email\":\"a@example.com\",\"otp\":\"" + BIG + "\",\"newPassword\":\"Abcdef12\"}",
                "{\"email\":\"a@example.com\",\"otp\":\"123456\",\"newPassword\":\"" + BIG + "\"}"})
            rejected(json(post("/api/auth/patient/reset-password"), body), "MSG-08");
        for (String body : new String[]{"{", "{}", "{\"currentPassword\":\"" + BIG + "\",\"newPassword\":\"Abcdef12\"}",
                "{\"currentPassword\":\"x\",\"newPassword\":\"" + BIG + "\"}"})
            rejected(json(post("/api/auth/change-password"), body), "MSG-08");
        verifyNoInteractions(recovery);
    }

    @Test void ownerAdministratorEndpointsRejectHostileInput() throws Exception {
        String base = "/api/v1/owner/administrator-accounts";
        for (String body : new String[]{"{", "{}", "{\"username\":\"" + BIG + "\",\"initialPassword\":\"Abcdef12\"}",
                "{\"username\":\"admin1\",\"initialPassword\":\"" + BIG + "\"}",
                "{\"username\":\"admin1\",\"initialPassword\":123}", "{\"username\":[\"x\"],\"initialPassword\":\"Abcdef12\"}"})
            rejected(json(post(base), body), "VALIDATION_FAILED");
        rejected(get(base).param("status", "BOGUS"), "VALIDATION_FAILED");
        rejected(get(base).param("page", "abc"), "VALIDATION_FAILED");
        rejected(get(base).param("size", "99999999999"), "VALIDATION_FAILED");
        rejected(get(base + "/not-a-uuid"), "VALIDATION_FAILED");
        rejected(post(base + "/not-a-uuid/activate"), "VALIDATION_FAILED");
        rejected(post(base + "/not-a-uuid/deactivate"), "VALIDATION_FAILED");
        rejected(post(base + "/not-a-uuid/password-reissues"), "VALIDATION_FAILED");
        verifyNoInteractions(owner);
    }

    @Test void patientAccountAdminTurnsConstraintViolationAndBadPathIntoBadRequest() throws Exception {
        // The real controller is @Validated: size=100000 raises ConstraintViolationException through the AOP proxy.
        when(patients.list(any(), any(), any(), anyInt(), anyInt()))
                .thenThrow(new ConstraintViolationException("size must be at most 100", Set.of()));
        rejected(get("/api/v1/admin/accounts").param("size", "100000"), "VALIDATION_FAILED");
        rejected(get("/api/v1/admin/accounts").param("page", "NaN"), "VALIDATION_FAILED");
        rejected(get("/api/v1/admin/accounts/not-a-uuid"), "VALIDATION_FAILED");
        rejected(post("/api/v1/admin/accounts/not-a-uuid/activation"), "VALIDATION_FAILED");
        rejected(post("/api/v1/admin/accounts/not-a-uuid/deactivation"), "VALIDATION_FAILED");
    }

    @Test void staffAccountAdminRejectsHostileCreateBodies() throws Exception {
        String base = "/api/v1/admin/staff-accounts";
        for (String body : new String[]{"{", "[]", "{}",
                "{\"role\":\"" + BIG + "\",\"username\":\"doctor1\",\"initialPassword\":\"Abcdef12\"}",
                "{\"role\":\"RECEPTIONIST\",\"username\":\"" + BIG + "\",\"initialPassword\":\"Abcdef12\"}",
                "{\"role\":\"RECEPTIONIST\",\"username\":\"reception1\",\"initialPassword\":\"" + BIG + "\"}",
                "{\"role\":{\"x\":1},\"username\":\"reception1\",\"initialPassword\":\"Abcdef12\"}"})
            rejected(json(post(base), body), "VALIDATION_FAILED");
        rejected(get(base).param("page", "NaN"), "VALIDATION_FAILED");
        rejected(get(base).param("size", "abc"), "VALIDATION_FAILED");
        rejected(post(base + "/not-a-uuid/activation"), "VALIDATION_FAILED");
        verifyNoInteractions(staffAccounts);
    }

    @Test void myAccountEndpointsRejectHostileInputWithMsg08() throws Exception {
        for (String body : new String[]{"{", "[]", "{\"displayName\":\"" + BIG + "\"}", "{\"displayName\":[\"x\"]}",
                "{\"displayName\":\"An\",\"role\":\"ADMIN\"}"})
            rejected(json(patch("/api/v1/me"), body), "MSG-08");
        for (String body : new String[]{"{", "{\"newEmail\":\"" + BIG + "\"}", "{\"newEmail\":{\"x\":1}}"})
            rejected(json(post("/api/v1/me/email-change"), body), "MSG-08");
        for (String body : new String[]{"{", "{\"code\":\"" + BIG + "\"}", "{\"code\":123456}"})
            rejected(json(post("/api/v1/me/email-change/verify"), body), "MSG-08");
        rejected(get("/api/v1/accounts/not-a-uuid/avatar"), "MSG-08");
        verifyNoInteractions(myAccount, emails);
    }

    @Test void passwordLongerThanBcryptLimitIsAnAuthenticationFailureNotAServerError() {
        AccountRepository accounts = mock(AccountRepository.class);
        AuditLogRepository audits = mock(AuditLogRepository.class);
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        AccountJpaEntity patient = new AccountJpaEntity();
        patient.setId(UUID.randomUUID());
        patient.setNormalizedEmail("patient@example.test");
        patient.setAccountType(AccountType.PATIENT);
        patient.setStatus(AccountStatus.ACTIVE);
        patient.setPasswordHash("hash");
        when(accounts.findByNormalizedEmail("patient@example.test")).thenReturn(Optional.of(patient));
        when(audits.countBySourceAndActionAndOutcomeAndIdentifierHmacAndOccurredAtAfter(
                anyString(), anyString(), anyString(), anyString(), any())).thenReturn(0L);
        // BCrypt in Spring Security 7 throws IllegalArgumentException for a password over 72 bytes.
        when(encoder.matches(anyString(), anyString()))
                .thenThrow(new IllegalArgumentException("password cannot be more than 72 bytes"));
        var properties = new AuthProperties(new AuthProperties.RateLimit(10, 60), null, null, null,
                new AuthProperties.RateLimit(3, 60), "v1", "v1", "test-secret");
        CredentialLoginService service = new CredentialLoginServiceImpl(accounts, mock(AuditLogWriter.class), audits,
                encoder, properties, mock(AuthConcurrencyRepository.class), java.time.Clock.systemUTC());

        assertEquals("AUTHENTICATION_FAILED", assertThrows(CredentialLoginException.class,
                () -> service.login("patient@example.test", "p".repeat(500), AccountType.PATIENT, "192.0.2.10"))
                .getMessage());
    }

    @Test void nulInLoginIdentifierNeverReachesTheDatabase() {
        // PostgreSQL cannot compare U+0000: the lookup would fail with a 500 instead of an authentication failure.
        AccountRepository accounts = mock(AccountRepository.class);
        AuditLogRepository audits = mock(AuditLogRepository.class);
        when(audits.countBySourceAndActionAndOutcomeAndIdentifierHmacAndOccurredAtAfter(
                anyString(), anyString(), anyString(), anyString(), any())).thenReturn(0L);
        var properties = new AuthProperties(new AuthProperties.RateLimit(10, 60), null, null, null,
                new AuthProperties.RateLimit(3, 60), "v1", "v1", "test-secret");
        CredentialLoginService service = new CredentialLoginServiceImpl(accounts, mock(AuditLogWriter.class), audits,
                mock(PasswordEncoder.class), properties, mock(AuthConcurrencyRepository.class),
                java.time.Clock.systemUTC());

        assertEquals("AUTHENTICATION_FAILED", assertThrows(CredentialLoginException.class,
                () -> service.login("a\u0000b@example.test", "Abcdef12", AccountType.PATIENT, "192.0.2.10")).getMessage());
        assertEquals("AUTHENTICATION_FAILED", assertThrows(CredentialLoginException.class,
                () -> service.loginStaff("doctor\u0000one", "Abcdef12", "192.0.2.11")).getMessage());
        assertEquals("AUTHENTICATION_FAILED", assertThrows(CredentialLoginException.class,
                () -> service.loginAdministrator("admin\u0000one", "Abcdef12", "192.0.2.12")).getMessage());
        verifyNoInteractions(accounts);
    }

    @Test void nulInAdministratorSearchTextIsRejectedBeforeTheQuery() {
        AccountRepository accounts = mock(AccountRepository.class);
        var service = new OwnerAdministratorService(accounts, mock(AuthConcurrencyRepository.class),
                mock(AuthSessionService.class), mock(VerificationCodeRepository.class),
                mock(AdministratorPasswordIssuer.class), mock(AdministratorAccountMapper.class));
        var owner = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.OWNER, UUID.randomUUID());

        assertEquals("VALIDATION_FAILED", assertThrows(AdministratorAccountException.class,
                () -> service.list(owner, "a\u0000b", null, 0, 20)).getMessage());
        verifyNoInteractions(accounts);
    }

    @Test void overLongOtpNeverReachesTheHashComparison() {
        var otp = new EmailOtpServiceImpl();
        String hash = otp.hash("123456");
        assertTrue(otp.matches("123456", hash));
        assertFalse(otp.matches("9".repeat(500), hash));
        assertFalse(otp.matches(null, hash));
    }
}
