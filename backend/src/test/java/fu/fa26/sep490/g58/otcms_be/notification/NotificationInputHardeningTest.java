package fu.fa26.sep490.g58.otcms_be.notification;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.notification.controller.MyNotificationController;
import fu.fa26.sep490.g58.otcms_be.notification.exception.NotificationExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.notification.model.dto.NotificationDtos.NotificationPage;
import fu.fa26.sep490.g58.otcms_be.notification.service.MyNotificationService;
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

/** Hostile query and path values on the notification inbox: 400/404 with the module's MSG code, never a 5xx. */
@WebMvcTest(MyNotificationController.class)
@Import({SecurityConfig.class, NotificationExceptionHandler.class, NotificationInputHardeningTest.Fixture.class})
class NotificationInputHardeningTest {
    @Autowired MockMvc mvc;
    @MockitoBean MyNotificationService notifications;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService access;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;
    final AuthenticatedAccount current = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.ADMIN, UUID.randomUUID());
    final String base = "/api/v1/me/notifications";

    @Test void wrongTypedQueryValuesAreMsg54() throws Exception {
        for (String[] pair : new String[][] {{"unread", "maybe"}, {"page", "abc"}, {"size", "abc"},
                {"page", "99999999999999999999"}, {"size", "99999999999999999999"}, {"page", "1.5"}}) {
            mvc.perform(get(base).with(actor()).param(pair[0], pair[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        verifyNoInteractions(notifications);
    }

    @Test void malformedNotificationIdIsMsg54WithoutTouchingTheService() throws Exception {
        for (String id : List.of("not-a-uuid", "1", "a".repeat(5000))) {
            mvc.perform(post(base + "/" + id + "/read").with(actor()).with(csrf()))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        verifyNoInteractions(notifications);
    }

    /** Out-of-range page and size are clamped by the service, so they are answered normally (200), not with an error. */
    @Test void negativePageAndHugeSizeAreHandedToTheClampingService() throws Exception {
        when(notifications.list(current, false, -5, 100000)).thenReturn(new NotificationPage(List.of(), 0, 100, 0, 1));
        mvc.perform(get(base).with(actor()).param("page", "-5").param("size", "100000"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items").isArray());
    }

    private RequestPostProcessor actor() {
        return authentication(new UsernamePasswordAuthenticationToken(current, null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
