package fu.fa26.sep490.g58.otcms_be.common.web;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Blocks operational and lookup APIs for receptionists who are not currently on an active assigned shift.
 * Personal endpoints (/api/auth/**, /api/v1/me/**) and GET /api/v1/reception/counter-claims remain accessible.
 */
public class ReceptionShiftGateInterceptor implements HandlerInterceptor {
    private final StaffRoomAssignmentQueryService roomAssignments;
    private final Clock clock;

    public ReceptionShiftGateInterceptor(StaffRoomAssignmentQueryService roomAssignments, Clock clock) {
        this.roomAssignments = roomAssignments;
        this.clock = clock == null ? Clock.systemUTC() : clock;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws IOException {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        if (roomAssignments == null) {
            return true;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedAccount actor)
                || actor.accountRole() != AccountRole.RECEPTIONIST) {
            return true;
        }

        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (isAlwaysAllowedForReceptionist(path, request.getMethod())) {
            return true;
        }

        if (roomAssignments.hasActiveReceptionShift(actor.accountId(), clock.instant())) {
            return true;
        }

        writeForbidden(request, response);
        return false;
    }

    private static boolean isAlwaysAllowedForReceptionist(String path, String method) {
        if (!path.startsWith("/api/")) {
            return true;
        }
        if (path.startsWith("/api/auth/") || path.startsWith("/api/v1/public/")) {
            return true;
        }
        if (path.equals("/api/v1/me") || path.startsWith("/api/v1/me/")) {
            return true;
        }
        if (path.startsWith("/api/v1/staff-profiles/") && path.endsWith("/photo")) {
            return true;
        }
        if ("GET".equalsIgnoreCase(method) && path.equals("/api/v1/reception/counter-claims")) {
            return true;
        }
        return false;
    }

    private void writeForbidden(HttpServletRequest request, HttpServletResponse response) throws IOException {
        response.setStatus(HttpStatus.FORBIDDEN.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        String correlationId = escapeJson(CorrelationIdFilter.current(request));
        Instant timestamp = clock.instant();
        response.getWriter().write("{\"error\":{\"code\":\"MSG-40\","
                + "\"message\":\"Receptionist is not on an active shift\",\"timestamp\":\""
                + timestamp + "\",\"correlationId\":\"" + correlationId + "\"}}");
    }

    private static String escapeJson(String value) {
        if (value == null) return "";
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
