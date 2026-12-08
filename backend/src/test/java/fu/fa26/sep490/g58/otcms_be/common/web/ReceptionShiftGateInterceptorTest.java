package fu.fa26.sep490.g58.otcms_be.common.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

class ReceptionShiftGateInterceptorTest {
    private static final UUID ACCOUNT_ID = UUID.randomUUID();
    private StaffRoomAssignmentQueryService roomAssignments;
    private ReceptionShiftGateInterceptor interceptor;

    @BeforeEach
    void setUp() {
        roomAssignments = mock(StaffRoomAssignmentQueryService.class);
        Clock clock = Clock.fixed(Instant.parse("2026-12-08T03:00:00Z"), ZoneOffset.UTC);
        interceptor = new ReceptionShiftGateInterceptor(roomAssignments, clock);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void blocksOperationalAndLookupApisWhenReceptionistIsOffShift() throws Exception {
        authenticate(AccountRole.RECEPTIONIST);
        when(roomAssignments.hasActiveReceptionShift(eq(ACCOUNT_ID), any())).thenReturn(false);

        for (String uri : List.of(
                "/api/v1/appointments",
                "/api/v1/patients",
                "/api/v1/staff/rooms",
                "/api/v1/clinic-services",
                "/api/v1/billing/items")) {
            var request = new MockHttpServletRequest("GET", uri);
            var response = new MockHttpServletResponse();
            assertThat(interceptor.preHandle(request, response, new Object())).isFalse();
            assertThat(response.getStatus()).isEqualTo(403);
            assertThat(response.getContentAsString()).contains("MSG-40");
        }

        var claimNextReq = new MockHttpServletRequest("POST", "/api/v1/reception/counter-claims/claim-next");
        var claimNextRes = new MockHttpServletResponse();
        assertThat(interceptor.preHandle(claimNextReq, claimNextRes, new Object())).isFalse();
        assertThat(claimNextRes.getStatus()).isEqualTo(403);
    }

    @Test
    void allowsPersonalAndShiftStatusEndpointsWhenReceptionistIsOffShift() throws Exception {
        authenticate(AccountRole.RECEPTIONIST);
        when(roomAssignments.hasActiveReceptionShift(eq(ACCOUNT_ID), any())).thenReturn(false);

        for (String uri : List.of(
                "/api/v1/me",
                "/api/v1/me/staff-profile",
                "/api/v1/me/staff-shifts",
                "/api/v1/me/shift-unavailability-requests",
                "/api/v1/me/notifications/unread-count",
                "/api/v1/reception/counter-claims",
                "/api/auth/logout")) {
            var request = new MockHttpServletRequest("GET", uri);
            var response = new MockHttpServletResponse();
            assertThat(interceptor.preHandle(request, response, new Object())).isTrue();
        }
    }

    @Test
    void allowsOperationalApisWhenReceptionistHasActiveShift() throws Exception {
        authenticate(AccountRole.RECEPTIONIST);
        when(roomAssignments.hasActiveReceptionShift(eq(ACCOUNT_ID), any())).thenReturn(true);

        var request = new MockHttpServletRequest("GET", "/api/v1/appointments");
        var response = new MockHttpServletResponse();
        assertThat(interceptor.preHandle(request, response, new Object())).isTrue();
    }

    @Test
    void doesNotGateOtherRoles() throws Exception {
        authenticate(AccountRole.DOCTOR);
        when(roomAssignments.hasActiveReceptionShift(any(), any())).thenReturn(false);

        var request = new MockHttpServletRequest("GET", "/api/v1/appointments");
        var response = new MockHttpServletResponse();
        assertThat(interceptor.preHandle(request, response, new Object())).isTrue();
    }

    private static void authenticate(AccountRole role) {
        var principal = new AuthenticatedAccount(ACCOUNT_ID, role, UUID.randomUUID());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, List.of()));
    }
}
