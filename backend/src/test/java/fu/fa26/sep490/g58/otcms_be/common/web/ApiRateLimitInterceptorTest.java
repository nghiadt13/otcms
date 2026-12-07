package fu.fa26.sep490.g58.otcms_be.common.web;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.ApiRateLimitProperties;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import static org.junit.jupiter.api.Assertions.*;

class ApiRateLimitInterceptorTest {
    private static final Clock FIXED_CLOCK = Clock.fixed(Instant.parse("2026-12-06T10:00:05Z"), ZoneOffset.UTC);

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void enforcesSeparateReadAndWriteLimitsAndReturns429Headers() throws Exception {
        ApiRateLimitProperties props = new ApiRateLimitProperties();
        props.setReadRequests(2);
        props.setWriteRequests(1);
        props.setWindowSeconds(60);
        ApiRateLimitInterceptor interceptor = new ApiRateLimitInterceptor(
                props, new ApiRateLimitLimiter(props, FIXED_CLOCK), null, FIXED_CLOCK);

        MockHttpServletRequest getReq = new MockHttpServletRequest("GET", "/api/v1/staff/rooms");
        getReq.setRemoteAddr("10.0.0.5");

        MockHttpServletResponse r1 = new MockHttpServletResponse();
        assertTrue(interceptor.preHandle(getReq, r1, new Object()));
        assertEquals("2", r1.getHeader("X-RateLimit-Limit"));
        assertEquals("1", r1.getHeader("X-RateLimit-Remaining"));

        MockHttpServletResponse r2 = new MockHttpServletResponse();
        assertTrue(interceptor.preHandle(getReq, r2, new Object()));
        assertEquals("0", r2.getHeader("X-RateLimit-Remaining"));

        MockHttpServletResponse r3 = new MockHttpServletResponse();
        assertFalse(interceptor.preHandle(getReq, r3, new Object()));
        assertEquals(429, r3.getStatus());
        assertEquals("55", r3.getHeader("Retry-After"));
        assertTrue(r3.getContentAsString().contains("RATE_LIMIT_EXCEEDED"));

        // Write bucket for same IP is independent
        MockHttpServletRequest postReq = new MockHttpServletRequest("POST", "/api/v1/appointments");
        postReq.setRemoteAddr("10.0.0.5");
        assertTrue(interceptor.preHandle(postReq, new MockHttpServletResponse(), new Object()));
        MockHttpServletResponse w2 = new MockHttpServletResponse();
        assertFalse(interceptor.preHandle(postReq, w2, new Object()));
        assertEquals(429, w2.getStatus());
    }

    @Test
    void authenticatedUsersOnSameIpHaveIndependentQuotas() throws Exception {
        ApiRateLimitProperties props = new ApiRateLimitProperties();
        props.setReadRequests(1);
        props.setWindowSeconds(60);
        ApiRateLimitInterceptor interceptor = new ApiRateLimitInterceptor(
                props, new ApiRateLimitLimiter(props, FIXED_CLOCK), null, FIXED_CLOCK);

        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/v1/staff/rooms");
        req.setRemoteAddr("192.168.1.10");

        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedAccount(UUID.randomUUID(), AccountRole.RECEPTIONIST, null), null, List.of()));
        assertTrue(interceptor.preHandle(req, new MockHttpServletResponse(), new Object()));
        assertFalse(interceptor.preHandle(req, new MockHttpServletResponse(), new Object()));

        // Different authenticated user on the same clinic IP still has full quota
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedAccount(UUID.randomUUID(), AccountRole.DOCTOR, null), null, List.of()));
        assertTrue(interceptor.preHandle(req, new MockHttpServletResponse(), new Object()));
    }

    @Test
    void skipsDedicatedPublicEndpointsAndWebhooks() throws Exception {
        ApiRateLimitProperties props = new ApiRateLimitProperties();
        props.setReadRequests(1);
        props.setWriteRequests(1);
        ApiRateLimitInterceptor interceptor = new ApiRateLimitInterceptor(
                props, new ApiRateLimitLimiter(props, FIXED_CLOCK), null, FIXED_CLOCK);

        MockHttpServletRequest catalog = new MockHttpServletRequest("GET", "/api/v1/clinic-services");
        assertTrue(interceptor.preHandle(catalog, new MockHttpServletResponse(), new Object()));
        assertTrue(interceptor.preHandle(catalog, new MockHttpServletResponse(), new Object()));

        MockHttpServletRequest webhook = new MockHttpServletRequest("POST", "/api/v1/payment-webhooks/payos");
        assertTrue(interceptor.preHandle(webhook, new MockHttpServletResponse(), new Object()));
        assertTrue(interceptor.preHandle(webhook, new MockHttpServletResponse(), new Object()));
    }
}
