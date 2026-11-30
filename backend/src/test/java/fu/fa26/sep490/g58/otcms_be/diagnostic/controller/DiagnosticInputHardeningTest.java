package fu.fa26.sep490.g58.otcms_be.diagnostic.controller;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.diagnostic.exception.DiagnosticApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.diagnostic.mapper.DiagnosticDtoMapper;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.DiagnosticFindingsService;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.DiagnosticRequestService;
import fu.fa26.sep490.g58.otcms_be.diagnostic.service.DiagnosticStatusService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * Input hardening of the diagnostic request and findings controllers: malformed bodies, unknown enums, oversized
 * text, out-of-range paging, bad identifiers and idempotency keys longer than the stored column are 4xx and never
 * reach the service.
 */
@WebMvcTest({DiagnosticRequestController.class, DiagnosticFindingsController.class})
@Import({SecurityConfig.class, DiagnosticApiExceptionHandler.class, CorrelationIdFilter.class,
        DiagnosticInputHardeningTest.Fixture.class})
class DiagnosticInputHardeningTest {
    @Autowired MockMvc mvc;
    @MockitoBean DiagnosticRequestService requests;
    @MockitoBean DiagnosticStatusService statuses;
    @MockitoBean DiagnosticFindingsService findings;
    @MockitoBean DiagnosticDtoMapper mapper;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService accounts;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;

    RequestPostProcessor actor(AccountRole role) {
        return authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedAccount(UUID.randomUUID(), role, null), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
    }

    @Test void cancellationRejectsMissingCauseUnknownCauseOversizedReasonAndOverlongKey() throws Exception {
        String path = "/api/v1/imaging-requests/{id}/cancellations";
        mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "cancel-1").header("X-Expected-Version", "1")
                .contentType("application/json").content("{\"reason\":\"" + "x".repeat(1001) + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "cancel-2").header("X-Expected-Version", "1")
                .contentType("application/json").content("{\"cause\":\"NOT_A_CAUSE\",\"reason\":\"late\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "k".repeat(129)).header("X-Expected-Version", "1")
                .contentType("application/json").content("{\"cause\":\"NOT_A_CAUSE\",\"reason\":\"late\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(requests);
    }

    @Test void listingRejectsOutOfRangePagingAndMalformedIdentifiers() throws Exception {
        var visitId = UUID.randomUUID();
        mvc.perform(get("/api/v1/visits/{id}/imaging-requests", visitId).param("page", "-1").with(actor(AccountRole.DOCTOR)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/visits/{id}/imaging-requests", visitId).param("size", "101").with(actor(AccountRole.DOCTOR)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/visits/{id}/imaging-requests", "not-a-uuid").with(actor(AccountRole.DOCTOR)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/imaging-requests/{id}", "not-a-uuid").with(actor(AccountRole.DOCTOR)))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(statuses);
    }

    @Test void findingsRejectMalformedOversizedAndOutOfRangeInputsBeforeTheService() throws Exception {
        String path = "/api/v1/imaging-requests/{id}/findings";
        var requestId = UUID.randomUUID();
        mvc.perform(post(path, requestId).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "f-1").header("X-Expected-Version", "1")
                .contentType("application/json").content("{\"content\":"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-39"));
        mvc.perform(post(path, requestId).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "f-2").header("X-Expected-Version", "1")
                .contentType("application/json").content("{\"content\":\"" + "x".repeat(20001) + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path, requestId).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "f-3").header("X-Expected-Version", "abc")
                .contentType("application/json").content("{\"content\":\"ok\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path, requestId).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "f-4").header("X-Expected-Version", "-1")
                .contentType("application/json").content("{\"content\":\"ok\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path, requestId).with(actor(AccountRole.DOCTOR)).with(csrf())
                .header("Idempotency-Key", "x".repeat(129)).header("X-Expected-Version", "1")
                .contentType("application/json").content("{\"content\":\"ok\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(findings);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
