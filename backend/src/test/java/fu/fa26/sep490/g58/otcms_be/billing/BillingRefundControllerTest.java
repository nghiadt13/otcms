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

/** UC56 AF2: the receptionist asks, the administrator approves or refuses; the receptionist cannot confirm. */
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
        when(refunds.listRefunds(any(), eq("PENDING"), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(new BillingReadService.ResultPage<>(List.of(), 0, 20, 0, 0));
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.RECEPTIONIST))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.ADMIN))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.DOCTOR))).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/refunds").with(actor(AccountRole.PATIENT))).andExpect(status().isForbidden());
        verify(refunds, times(2)).listRefunds(any(), eq("PENDING"), isNull(), isNull(), eq(0), eq(20));
    }

    @Test void theMethodAndPickupDayFiltersReachTheServiceAndPatientsMayReadTheBankList() throws Exception {
        when(refunds.listRefunds(any(), eq("REFUNDED"), eq("BANK_TRANSFER"), isNull(), eq(0), eq(20)))
                .thenReturn(new BillingReadService.ResultPage<>(List.of(), 0, 20, 0, 0));
        mvc.perform(get("/api/v1/admin/refunds?status=REFUNDED&method=BANK_TRANSFER").with(actor(AccountRole.ADMIN)))
                .andExpect(status().isOk());
        verify(refunds).listRefunds(any(), eq("REFUNDED"), eq("BANK_TRANSFER"), isNull(), eq(0), eq(20));
        var day = java.time.LocalDate.parse("2026-12-14");
        when(refunds.listRefunds(any(), eq("PENDING"), eq("COUNTER"), eq(day), eq(0), eq(20)))
                .thenReturn(new BillingReadService.ResultPage<>(List.of(), 0, 20, 0, 0));
        mvc.perform(get("/api/v1/admin/refunds?method=COUNTER&pickupDate=2026-12-14").with(actor(AccountRole.RECEPTIONIST)))
                .andExpect(status().isOk());
        verify(refunds).listRefunds(any(), eq("PENDING"), eq("COUNTER"), eq(day), eq(0), eq(20));
        mvc.perform(get("/api/v1/refund-banks").with(actor(AccountRole.PATIENT))).andExpect(status().isOk());
    }

    @Test void onlyTheReceptionistHandsOverACounterRefund() throws Exception {
        var itemId = UUID.randomUUID();
        when(refunds.handOverCounterRefund(eq(itemId), eq("Đã đối chiếu CCCD"), any())).thenReturn(refund(itemId, "REFUNDED"));
        mvc.perform(post("/api/v1/invoice-items/{id}/counter-refund-handover", itemId).with(actor(AccountRole.RECEPTIONIST))
                        .with(csrf()).contentType("application/json").content("{\"note\":\"Đã đối chiếu CCCD\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REFUNDED"));
        verify(refunds).handOverCounterRefund(eq(itemId), eq("Đã đối chiếu CCCD"),
                argThat(account -> account != null && account.accountRole() == AccountRole.RECEPTIONIST));
        for (AccountRole role : List.of(AccountRole.ADMIN, AccountRole.OWNER, AccountRole.DOCTOR, AccountRole.PATIENT)) {
            mvc.perform(post("/api/v1/invoice-items/{id}/counter-refund-handover", itemId).with(actor(role)).with(csrf())
                            .contentType("application/json").content("{\"note\":\"x\"}"))
                    .andExpect(status().isForbidden());
        }
        verifyNoMoreInteractions(refunds);
    }

    private BillingRefundService.Refund refund(UUID itemId, String status) {
        return new BillingRefundService.Refund(itemId, UUID.randomUUID(), "INV-1", UUID.randomUUID(), "Patient",
                "Consultation fee", BigDecimal.TEN, status, "Doctor on leave", null, null,
                Instant.parse("2026-11-29T02:00:00Z"), UUID.randomUUID(), "At the desk", null,
                "COUNTER", null, null, null, null, null, null, null, null, null, null);
    }

    @Test void onlyAdministratorsAnswerANotReceivedReport() throws Exception {
        var itemId = UUID.randomUUID();
        String body = "{\"resolution\":\"RETRANSFERRED\",\"note\":\"GD 123\"}";
        when(refunds.resolveRefundReceiptDispute(eq(itemId), eq("RETRANSFERRED"), eq("GD 123"), any()))
                .thenReturn(refund(itemId, "REFUNDED"));
        for (AccountRole role : List.of(AccountRole.ADMIN, AccountRole.OWNER)) {
            mvc.perform(post("/api/v1/invoice-items/{id}/refund-dispute-resolution", itemId).with(actor(role)).with(csrf())
                            .contentType("application/json").content(body))
                    .andExpect(status().isOk());
        }
        for (AccountRole role : List.of(AccountRole.RECEPTIONIST, AccountRole.DOCTOR, AccountRole.PATIENT)) {
            mvc.perform(post("/api/v1/invoice-items/{id}/refund-dispute-resolution", itemId).with(actor(role)).with(csrf())
                            .contentType("application/json").content(body))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-dispute-resolution", itemId).with(actor(AccountRole.ADMIN))
                        .with(csrf()).contentType("application/json").content("{\"resolution\":\"VERIFIED_SENT\",\"note\":\" \"}"))
                .andExpect(status().isBadRequest());
        verify(refunds, times(2)).resolveRefundReceiptDispute(eq(itemId), eq("RETRANSFERRED"), eq("GD 123"), any());
    }

    @Test void adminApprovesTheRefundAndHisAccountReachesTheService() throws Exception {
        var itemId = UUID.randomUUID();
        when(refunds.confirmRefund(eq(itemId), eq("Paid at the desk"), any())).thenReturn(refund(itemId, "REFUNDED"));
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", itemId).with(actor(AccountRole.ADMIN)).with(csrf())
                        .contentType("application/json").content("{\"note\":\"Paid at the desk\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REFUNDED"));
        verify(refunds).confirmRefund(eq(itemId), eq("Paid at the desk"),
                argThat(account -> account != null && account.accountRole() == AccountRole.ADMIN));
    }

    @Test void receptionistDoctorAndPatientCannotConfirmARefund() throws Exception {
        for (AccountRole role : List.of(AccountRole.RECEPTIONIST, AccountRole.DOCTOR, AccountRole.PATIENT)) {
            mvc.perform(post("/api/v1/invoice-items/{id}/refund-confirmation", UUID.randomUUID()).with(actor(role)).with(csrf())
                            .contentType("application/json").content("{}"))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(refunds);
    }

    @Test void receptionistSendsTheApprovalRequestAndOnlyShe() throws Exception {
        var itemId = UUID.randomUUID();
        when(refunds.requestRefundApproval(eq(itemId), eq("At the desk"), any())).thenReturn(refund(itemId, "REFUND_PENDING"));
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-request", itemId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                        .contentType("application/json").content("{\"note\":\"At the desk\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.requestNote").value("At the desk"));
        verify(refunds).requestRefundApproval(eq(itemId), eq("At the desk"),
                argThat(account -> account != null && account.accountRole() == AccountRole.RECEPTIONIST));
        for (AccountRole role : List.of(AccountRole.ADMIN, AccountRole.OWNER, AccountRole.DOCTOR)) {
            mvc.perform(post("/api/v1/invoice-items/{id}/refund-request", itemId).with(actor(role)).with(csrf())
                            .contentType("application/json").content("{}"))
                    .andExpect(status().isForbidden());
        }
        verifyNoMoreInteractions(refunds);
    }

    @Test void adminRejectsWithAReasonAndReceptionistCannot() throws Exception {
        var itemId = UUID.randomUUID();
        when(refunds.rejectRefundRequest(eq(itemId), eq("Not a clinic fault"), any())).thenReturn(refund(itemId, "REFUND_PENDING"));
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-rejection", itemId).with(actor(AccountRole.ADMIN)).with(csrf())
                        .contentType("application/json").content("{\"reason\":\"Not a clinic fault\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-rejection", itemId).with(actor(AccountRole.ADMIN)).with(csrf())
                        .contentType("application/json").content("{\"reason\":\" \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/invoice-items/{id}/refund-rejection", itemId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                        .contentType("application/json").content("{\"reason\":\"No\"}"))
                .andExpect(status().isForbidden());
        verify(refunds).rejectRefundRequest(eq(itemId), eq("Not a clinic fault"), any());
        verifyNoMoreInteractions(refunds);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
