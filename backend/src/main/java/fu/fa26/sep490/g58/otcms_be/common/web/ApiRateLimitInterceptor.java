package fu.fa26.sep490.g58.otcms_be.common.web;

import fu.fa26.sep490.g58.otcms_be.appointment.web.TrustedProxyIpResolver;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.ApiRateLimitProperties;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Applies a general rate limit to /api/v1/** endpoints:
 * - Authenticated requests are keyed by accountId so staff on shared clinic Wi-Fi do not share one IP quota.
 * - Unauthenticated requests are keyed by client IP.
 * - Excludes /api/v1/payment-webhooks/** and the two public GET/HEAD endpoints already covered by PublicRequestRateLimitInterceptor.
 */
public class ApiRateLimitInterceptor implements HandlerInterceptor {
    private static final Set<String> DEDICATED_PUBLIC_GET_PATHS = Set.of(
            "/api/v1/clinic-services",
            "/api/v1/appointments/availability"
    );

    private final ApiRateLimitProperties properties;
    private final ApiRateLimitLimiter limiter;
    private final TrustedProxyIpResolver ipResolver;
    private final Clock clock;

    public ApiRateLimitInterceptor(ApiRateLimitProperties properties, ApiRateLimitLimiter limiter,
            TrustedProxyIpResolver ipResolver, Clock clock) {
        this.properties = properties;
        this.limiter = limiter;
        this.ipResolver = ipResolver;
        this.clock = clock;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
        if (!properties.isEnabled()) return true;
        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) return true;

        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (!path.startsWith("/api/v1/") || path.startsWith("/api/v1/payment-webhooks/")) {
            return true;
        }
        boolean isRead = "GET".equalsIgnoreCase(method) || "HEAD".equalsIgnoreCase(method);
        if (isRead && DEDICATED_PUBLIC_GET_PATHS.contains(path)) {
            return true;
        }

        ApiRateLimitLimiter.Bucket bucket = isRead
                ? ApiRateLimitLimiter.Bucket.READ
                : ApiRateLimitLimiter.Bucket.WRITE;
        String subjectKey = resolveSubjectKey(request);
        ApiRateLimitLimiter.Decision decision = limiter.acquire(bucket, subjectKey);

        response.setHeader("X-RateLimit-Limit", Integer.toString(decision.limit()));
        response.setHeader("X-RateLimit-Remaining", Integer.toString(decision.remaining()));
        if (decision.allowed()) {
            return true;
        }

        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader("Retry-After", Long.toString(decision.retryAfterSeconds()));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        String correlationId = escapeJson(CorrelationIdFilter.current(request));
        Instant timestamp = clock == null ? null : clock.instant();
        if (timestamp == null) timestamp = Instant.now();
        response.getWriter().write("{\"error\":{\"code\":\"RATE_LIMIT_EXCEEDED\","
                + "\"message\":\"Too many requests. Please try again later.\",\"timestamp\":\""
                + timestamp + "\",\"correlationId\":\"" + correlationId + "\"}}");
        return false;
    }

    private String resolveSubjectKey(HttpServletRequest request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthenticatedAccount account && account.accountId() != null) {
            return "user:" + account.accountId();
        }
        String ip = ipResolver != null ? ipResolver.resolve(request) : request.getRemoteAddr();
        return "ip:" + (ip == null || ip.isBlank() ? "unknown" : ip);
    }

    private static String escapeJson(String value) {
        StringBuilder escaped = new StringBuilder(value.length());
        for (int index = 0; index < value.length(); index++) {
            char character = value.charAt(index);
            switch (character) {
                case '"' -> escaped.append("\\\"");
                case '\\' -> escaped.append("\\\\");
                default -> {
                    if (character < 0x20) escaped.append(String.format("\\u%04x", (int) character));
                    else escaped.append(character);
                }
            }
        }
        return escaped.toString();
    }
}
