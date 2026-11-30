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
import fu.fa26.sep490.g58.otcms_be.billing.controller.InvoiceController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.PaymentController;
import fu.fa26.sep490.g58.otcms_be.billing.controller.PaymentWebhookController;
import fu.fa26.sep490.g58.otcms_be.billing.exception.*;
import fu.fa26.sep490.g58.otcms_be.billing.service.BillingRefundService;
import fu.fa26.sep490.g58.otcms_be.billing.service.InvoiceService;
import fu.fa26.sep490.g58.otcms_be.billing.service.PaymentGatewayRegistry;
import fu.fa26.sep490.g58.otcms_be.billing.service.PaymentService;
import fu.fa26.sep490.g58.otcms_be.common.security.*;
import fu.fa26.sep490.g58.otcms_be.common.web.*;
import fu.fa26.sep490.g58.otcms_be.config.*;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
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

/**
 * Input hardening of the billing controllers: malformed JSON, unknown enums, null list elements, oversized
 * bodies, bad path/query types and bad idempotency keys are client errors (4xx) and never reach the service.
 */
@WebMvcTest({InvoiceController.class, PaymentController.class, PaymentWebhookController.class, BillingRefundController.class})
@Import({SecurityConfig.class, BillingExceptionHandler.class, BillingReadApiExceptionHandler.class, CorrelationIdFilter.class,
        BillingInputHardeningTest.Fixture.class})
class BillingInputHardeningTest {
    private static final String KEY = "Idempotency-Key";
    @Autowired MockMvc mvc;
    @MockitoBean InvoiceService invoices;
    @MockitoBean PaymentService payments;
    @MockitoBean PaymentGatewayRegistry gateways;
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

    private static String uuidList(int count) {
        return IntStream.range(0, count).mapToObj(i -> "\"" + UUID.randomUUID() + "\"").collect(Collectors.joining(","));
    }

    @Test void counterPaymentRejectsNullItemIdMissingOrOverlongKeyWithoutCallingService() throws Exception {
        var invoiceId = UUID.randomUUID();
        String path = "/api/v1/invoices/{id}/counter-payments";
        mvc.perform(post(path, invoiceId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                .header(KEY, "cash-1").contentType("application/json")
                .content("{\"itemIds\":[null],\"method\":\"CASH\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, invoiceId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                .header(KEY, "k".repeat(129)).contentType("application/json")
                .content("{\"itemIds\":[\"" + UUID.randomUUID() + "\"],\"method\":\"CASH\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, invoiceId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                .contentType("application/json")
                .content("{\"itemIds\":[\"" + UUID.randomUUID() + "\"],\"method\":\"CASH\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(path, invoiceId).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                .header(KEY, "cash-2").contentType("application/json")
                .content("{\"itemIds\":[" + uuidList(201) + "],\"method\":\"CASH\"}")).andExpect(status().isBadRequest());
        verifyNoInteractions(payments);
    }

    @Test void paymentAttemptRejectsUnknownChannelNullItemIdAndMalformedBody() throws Exception {
        String path = "/api/v1/invoices/{id}/payment-attempts";
        for (String body : List.of("{\"channel\":\"BITCOIN\"}", "{\"itemIds\":[null]}", "{\"itemIds\":[" + uuidList(201) + "]}", "{\"itemIds\":")) {
            mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.PATIENT)).with(csrf())
                    .header(KEY, "pay-1").contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(payments);
    }

    @Test void visitInvoiceRejectsEmptyNullOrOutOfRangeItemsAndMalformedBody() throws Exception {
        String path = "/api/v1/visits/{id}/invoices";
        String service = UUID.randomUUID().toString();
        List<String> bodies = List.of(
                "{\"items\":[]}",
                "{\"items\":[null]}",
                "{\"items\":[{\"serviceId\":null,\"quantity\":1}]}",
                "{\"items\":[{\"serviceId\":\"" + service + "\",\"quantity\":0}]}",
                "{\"items\":[{\"serviceId\":\"" + service + "\",\"quantity\":-3}]}",
                "{\"items\":[{\"serviceId\":\"" + service + "\",\"quantity\":\"many\"}]}",
                "{\"items\":[{\"serviceId\":\"not-a-uuid\",\"quantity\":1}]}",
                "{\"items\":[" + IntStream.range(0, 51).mapToObj(i -> "{\"serviceId\":\"" + service + "\",\"quantity\":1}")
                        .collect(Collectors.joining(",")) + "]}",
                "{\"items\":");
        for (String body : bodies) {
            mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                    .contentType("application/json").content(body)).andExpect(status().isBadRequest());
        }
        verifyNoInteractions(invoices);
    }

    @Test void badPathAndPagingTypesAreMsg39ClientErrors() throws Exception {
        mvc.perform(get("/api/v1/invoices/{id}", "not-a-uuid").with(actor(AccountRole.PATIENT)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-39"));
        mvc.perform(get("/api/v1/me/invoices").param("size", "abc").with(actor(AccountRole.PATIENT)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-39"));
        mvc.perform(get("/api/v1/admin/refunds").param("page", "abc").with(actor(AccountRole.ADMIN)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-39"));
        verifyNoInteractions(invoices, refunds);
    }

    @Test void refundNoteAndBodyLimitsAreEnforcedBeforeTheService() throws Exception {
        String path = "/api/v1/invoice-items/{id}/refund-confirmation";
        mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                .contentType("application/json").content("{\"note\":\"" + "x".repeat(100000) + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path, UUID.randomUUID()).with(actor(AccountRole.RECEPTIONIST)).with(csrf())
                .contentType("application/json").content("{\"note\":")).andExpect(status().isBadRequest());
        verifyNoInteractions(refunds);
    }

    @Test void malformedWebhookBodyIsAClientErrorAndNeverReachesThePaymentService() throws Exception {
        mvc.perform(post("/api/v1/payment-webhooks/payos").with(csrf())
                .contentType("application/json").content("{\"data\":")).andExpect(status().is4xxClientError());
        verifyNoInteractions(payments, gateways);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
