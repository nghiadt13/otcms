package fu.fa26.sep490.g58.otcms_be.activitylog;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import fu.fa26.sep490.g58.otcms_be.activitylog.controller.ActivityLogController;
import fu.fa26.sep490.g58.otcms_be.activitylog.exception.ActivityLogOperationException;
import fu.fa26.sep490.g58.otcms_be.activitylog.service.ActivityLogService;
import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Hostile query values on the activity log: always a 4xx with the module's MSG code, never a 5xx. */
@WebMvcTest(ActivityLogController.class)
@Import({SecurityConfig.class, ActivityLogInputHardeningTest.Fixture.class})
class ActivityLogInputHardeningTest {
    @Autowired private MockMvc mvc;
    @MockitoBean private ActivityLogService query;
    @MockitoBean private JwtTokenService tokens;
    @MockitoBean private AccountAccessService access;
    @MockitoBean private AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean private PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean private ProductionReadinessGateInterceptor productionReadinessGateInterceptor;
    private final String base = "/api/v1/admin/activity-logs";

    @Test void nonNumericOrOverflowingPageAndSizeAreMsg54() throws Exception {
        for (String[] pair : new String[][] {{"page", "abc"}, {"size", "abc"}, {"page", "99999999999999999999"},
                {"size", "99999999999999999999"}, {"page", "1.5"}}) {
            mvc.perform(get(base).with(user("admin").roles("ADMIN")).param(pair[0], pair[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        verifyNoInteractions(query);
    }

    @Test void serviceRejectionOfBadCriteriaIsMsg54AndUnknownIdIsMsg50() throws Exception {
        when(query.list(anyString(), anyString(), anyString(), anyString(), anyString(), anyInt(), anyInt()))
                .thenThrow(new ActivityLogOperationException("MSG-54"));
        var admin = user("admin").roles("ADMIN");
        mvc.perform(get(base).with(admin).param("size", "100000").param("from", "2026-12-31").param("to", "2026-01-01")
                        .param("record", "x".repeat(100_000)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        when(query.detail(anyString())).thenThrow(new ActivityLogOperationException("MSG-50"));
        mvc.perform(get(base + "/" + "a".repeat(5000)).with(admin))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("MSG-50"));
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
