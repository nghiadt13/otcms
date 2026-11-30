package fu.fa26.sep490.g58.otcms_be.imaging.controller;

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
import fu.fa26.sep490.g58.otcms_be.imaging.exception.ImagingApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.imaging.service.ImagingReconciliationService;
import fu.fa26.sep490.g58.otcms_be.imaging.service.impl.ImagingAuditPersistenceService;
import fu.fa26.sep490.g58.otcms_be.imaging.service.impl.ImagingViewerGrantService;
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
 * Input hardening of the imaging viewer-grant and reconciliation controllers: malformed bodies, unknown purposes or
 * decisions, malformed study references, bad paging and filters are 4xx and never reach the service.
 */
@WebMvcTest({ImagingViewerGrantController.class, ImagingReconciliationController.class})
@Import({SecurityConfig.class, ImagingApiExceptionHandler.class, CorrelationIdFilter.class,
        ImagingInputHardeningTest.Fixture.class})
class ImagingInputHardeningTest {
    @Autowired MockMvc mvc;
    @MockitoBean ImagingViewerGrantService grants;
    @MockitoBean ImagingReconciliationService reconciliation;
    @MockitoBean ImagingAuditPersistenceService audit;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService accounts;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;

    RequestPostProcessor actor(AccountRole role) {
        return authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedAccount(UUID.randomUUID(), role, null), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
    }

    @Test void viewerGrantRejectsMalformedStudyRefMissingOrUnknownPurposeBeforeTheService() throws Exception {
        String path = "/api/v1/imaging/studies/{studyRef}/viewer-grants";
        mvc.perform(post(path, "bad.study").with(actor(AccountRole.DOCTOR)).with(csrf())
                .contentType("application/json").content("{\"purpose\":\"DOCTOR_REVIEW\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, "a".repeat(5000)).with(actor(AccountRole.DOCTOR)).with(csrf())
                .contentType("application/json").content("{\"purpose\":\"DOCTOR_REVIEW\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, "img_1").with(actor(AccountRole.DOCTOR)).with(csrf())
                .contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, "img_1").with(actor(AccountRole.DOCTOR)).with(csrf())
                .contentType("application/json").content("{\"purpose\":\"ADMIN_VIEW\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, "img_1").with(actor(AccountRole.DOCTOR)).with(csrf())
                .contentType("application/json").content("{\"purpose\":")).andExpect(status().isBadRequest());
        verifyNoInteractions(grants);
    }

    @Test void reconciliationDecisionRejectsUnknownDecisionBadReferenceAndMalformedBody() throws Exception {
        String path = "/api/v1/imaging/reconciliation-cases/{id}/decisions";
        for (String body : List.of(
                "{\"decision\":\"DELETE_ALL\",\"resolutionRef\":\"INC-1\"}",
                "{\"decision\":\"START_REVIEW\",\"resolutionRef\":\"INC-abc\"}",
                "{\"decision\":\"START_REVIEW\",\"resolutionRef\":\"" + "9".repeat(100000) + "\"}",
                "{\"decision\":\"START_REVIEW\"")) {
            mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.ADMIN)).with(csrf())
                    .contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(reconciliation);
    }

    @Test void reconciliationListRejectsMalformedPagingAndUnknownFilters() throws Exception {
        String path = "/api/v1/imaging/reconciliation-cases";
        mvc.perform(get(path).param("page", "abc").with(actor(AccountRole.ADMIN)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(get(path).param("size", "100000").with(actor(AccountRole.ADMIN))).andExpect(status().isBadRequest());
        mvc.perform(get(path).param("state", "DONE").with(actor(AccountRole.ADMIN))).andExpect(status().isBadRequest());
        mvc.perform(get(path).param("classification", "NOPE").with(actor(AccountRole.ADMIN))).andExpect(status().isBadRequest());
        verifyNoInteractions(reconciliation);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
