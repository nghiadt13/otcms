package fu.fa26.sep490.g58.otcms_be.billing;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.billing.controller.BillingRefundController;
import fu.fa26.sep490.g58.otcms_be.billing.exception.*;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingReadService;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.common.security.*;
import fu.fa26.sep490.g58.otcms_be.common.web.*;
import fu.fa26.sep490.g58.otcms_be.config.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** UC56 AF2: the receptionist lists and confirms cash refunds at the counter, as the administrator does. */
@WebMvcTest(BillingRefundController.class)
@Import({SecurityConfig.class, BillingExceptionHandler.class, CorrelationIdFilter.class, BillingRefundControllerTest.Fixture.class})
class BillingRefundControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean BillingRefundService refunds;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService accounts;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;

    RequestPostProcessor actor(AccountRole role) {
        return authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedAccount(UUID.randomUUID(), role, null), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
    }

    @Test void receptionistAndAdministratorListPendingRefundsWhileOtherRolesAreDenied() throws Exception {
        when(refunds.listRefunds(any(), eq("PENDING"), eq(0), eq(20)))
                .thenReturn(new BillingReadService.ResultPage<>(List.of(), 0, 20, 0, 0));
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.RECEPTIONIST))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.ADMIN))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.DOCTOR))).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.PATIENT))).andExpect(status().isForbidden());
        verify(refunds, times(2)).listRefunds(any(), eq("PENDING"), eq(0), eq(20));
    }

    @Test void receptionistConfirmsTheCashRefundAndHerAccountReachesTheService() throws Exception {
        var itemId = UUID.randomUUID();
        when(refunds.confirmRefund(eq(itemId), eq("Paid at the desk"), any())).thenReturn(new BillingRefundService.Refund(
                itemId, UUID.randomUUID(), "INV-1", UUID.randomUUID(), "Patient", "Consultation fee", BigDecimal.TEN,
                "REFUNDED", "Doctor on leave", Instant.parse("2026-11-29T02:00:00Z"), UUID.randomUUID()));
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", itemId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                        .contentType("application/json").content("{\"note\":\"Paid at the desk\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REFUNDED"));
        verify(refunds).confirmRefund(eq(itemId), eq("Paid at the desk"),
                argThat(account -> account != null && account.accountRole() == AccountRole.RECEPTIONIST));
    }

    @Test void doctorCannotConfirmARefund() throws Exception {
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", UUID.randomUUID()).with(actor(AccountRole.DOCTOR)).with(csrf())
                        .contentType("application/json").content("{}"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(refunds);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
