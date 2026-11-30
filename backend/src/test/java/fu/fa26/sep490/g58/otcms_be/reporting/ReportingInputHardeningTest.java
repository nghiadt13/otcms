package fu.fa26.sep490.g58.otcms_be.reporting;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.reporting.controller.OwnerAnalyticsController;
import fu.fa26.sep490.g58.otcms_be.reporting.controller.OwnerFinanceController;
import fu.fa26.sep490.g58.otcms_be.reporting.controller.ReportingController;
import fu.fa26.sep490.g58.otcms_be.reporting.exception.ReportingOperationException;
import fu.fa26.sep490.g58.otcms_be.reporting.service.OwnerAnalyticsService;
import fu.fa26.sep490.g58.otcms_be.reporting.service.OwnerFinanceService;
import fu.fa26.sep490.g58.otcms_be.reporting.service.ReportingService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Hostile dates, subjects and bodies on the report endpoints: always 400 with MSG-72, never a 5xx. */
@WebMvcTest({ReportingController.class, OwnerAnalyticsController.class, OwnerFinanceController.class})
@Import({SecurityConfig.class, ReportingInputHardeningTest.Fixture.class})
class ReportingInputHardeningTest {
    @Autowired MockMvc mvc;
    @MockitoBean ReportingService reporting;
    @MockitoBean OwnerAnalyticsService analytics;
    @MockitoBean OwnerFinanceService finance;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService access;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;

    /** Periods the period parser must refuse: fake days, reversed range, over 90 days, one side only, huge text. */
    private static final List<String[]> BAD_PERIODS = List.of(
            new String[] {"2026-02-30", "2026-03-01"}, new String[] {"2026-13-01", "2026-13-02"},
            new String[] {"2026-03-10", "2026-03-01"}, new String[] {"2026-01-01", "2026-12-31"},
            new String[] {"01/03/2026", "02/03/2026"}, new String[] {"+999999999-01-01", "+999999999-01-02"},
            new String[] {"x".repeat(100_000), "2026-03-01"}, new String[] {"", ""});

    @Test void dashboardAndExportRejectBadPeriodsWithMsg72() throws Exception {
        for (String[] p : BAD_PERIODS) {
            mvc.perform(get("/api/v1/admin/dashboard").with(user("admin").roles("ADMIN")).param("from", p[0]).param("to", p[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
            mvc.perform(get("/api/v1/admin/reports/export").with(user("admin").roles("ADMIN")).param("subject", "VISITS")
                            .param("from", p[0]).param("to", p[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
        }
        // Only one side of the period is given.
        mvc.perform(get("/api/v1/admin/dashboard").with(user("admin").roles("ADMIN")).param("from", "2026-03-01"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
        verifyNoInteractions(analytics, finance);
    }

    @Test void exportRejectsMissingSubjectAndUnknownFormat() throws Exception {
        mvc.perform(get("/api/v1/admin/reports/export").with(user("admin").roles("ADMIN")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
        mvc.perform(get("/api/v1/admin/reports/export").with(user("admin").roles("ADMIN")).param("subject", "VISITS")
                        .param("format", "xlsx"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
    }

    @Test void reportBodyThatIsBrokenWrongTypedMissingOrOverlongIsMsg72() throws Exception {
        when(reporting.report(anyString(), any(), any()))
                .thenThrow(new ReportingOperationException(ReportingOperationException.Reason.INVALID_REPORT));
        String huge = "x".repeat(100_000);
        for (String body : List.of("{", "[]", "\"text\"", "{}", "{\"subject\":null,\"from\":null,\"to\":null}",
                "{\"subject\":[1],\"from\":\"2026-01-01\",\"to\":\"2026-01-02\"}",
                "{\"subject\":\"VISITS\",\"from\":\"2026-02-30\",\"to\":\"2026-03-01\"}",
                "{\"subject\":\"VISITS\",\"from\":\"2026-01-01\",\"to\":\"2026-12-31\"}",
                "{\"subject\":\"" + huge + "\",\"from\":\"2026-01-01\",\"to\":\"2026-01-02\"}",
                "{\"subject\":\"VISITS\",\"from\":\"2026-01-01\",\"to\":\"2026-01-02\",\"breakdown\":\"" + huge + "\"}")) {
            mvc.perform(post("/api/v1/admin/reports").with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
        }
    }

    @Test void ownerOverviewsRequireBothValidDates() throws Exception {
        for (String path : List.of("/api/v1/owner/analytics", "/api/v1/owner/finance")) {
            mvc.perform(get(path).with(user("owner").roles("OWNER")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
            mvc.perform(get(path).with(user("owner").roles("OWNER")).param("from", "2026-03-01"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
            for (String[] p : BAD_PERIODS) {
                mvc.perform(get(path).with(user("owner").roles("OWNER")).param("from", p[0]).param("to", p[1]))
                        .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-72"));
            }
        }
        verifyNoInteractions(analytics, finance);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
