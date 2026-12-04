package fu.fa26.sep490.g58.otcms_be.visit;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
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
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.visit.controller.*;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitReadApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.visit.service.*;
import java.time.Clock;
import java.util.Collections;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** Hostile bodies, ids, dates and paging on the visit and queue endpoints: always 4xx with the module's code. */
@WebMvcTest({MyVisitController.class, QueueRoomController.class, ReceptionVisitQueryController.class,
        ServiceWorklistController.class, StaffRoomQueryController.class, VisitCareAssignmentController.class,
        VisitExamQueueController.class, VisitLifecycleController.class, VisitReceptionReadController.class,
        VisitRoomAdminController.class, WalkInVisitController.class, WalkInVisitLifecycleController.class})
@Import({SecurityConfig.class, VisitApiExceptionHandler.class, VisitReadApiExceptionHandler.class,
        CorrelationIdFilter.class, VisitInputHardeningTest.Fixture.class})
class VisitInputHardeningTest {
    @Autowired MockMvc mvc;
    @MockitoBean MyVisitListService myVisits;
    @MockitoBean QueueStateMachine queue;
    @MockitoBean ReceptionVisitQueryService receptionVisits;
    @MockitoBean ServiceWorklistQueryService worklist;
    @MockitoBean StaffRoomScopeService staffRooms;
    @MockitoBean ManageVisitCareAssignmentService careAssignments;
    @MockitoBean VisitExamQueueReadService examReads;
    @MockitoBean VisitReturnService returns;
    @MockitoBean AttendingDoctorTransferService doctorTransfers;
    @MockitoBean ServiceOrderRoomTransferService roomTransfers;
    @MockitoBean WalkInRoomSuggestionService suggestions;
    @MockitoBean VisitReceptionReadService receptionReads;
    @MockitoBean ManageVisitRoomService rooms;
    @MockitoBean CreateWalkInVisitService createWalkIn;
    @MockitoBean WalkInVisitLifecycleService lifecycle;
    @MockitoBean AppointmentBookingProperties booking;
    @MockitoBean Clock clock;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService accounts;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;
    final UUID id = UUID.randomUUID();
    static final String HUGE = "x".repeat(100_000);

    RequestPostProcessor actor(AccountRole role) {
        return authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedAccount(UUID.randomUUID(), role, null),
                null, List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
    }

    void expect400(MockHttpServletRequestBuilder request, String code) throws Exception {
        mvc.perform(request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value(code));
    }

    MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body, AccountRole role) {
        return request.with(actor(role)).with(csrf()).contentType("application/json").content(body);
    }

    @Test void queueReturnRejectsBrokenOverlongOrMistypedBodiesWithMsg39() throws Exception {
        for (String body : List.of("{", "[]", "{\"reason\":\"" + "r".repeat(501) + "\"}", "{\"reason\":\"" + HUGE + "\"}",
                "{\"beforeEntryId\":\"not-a-uuid\",\"reason\":\"ok\"}")) {
            expect400(json(post("/api/v1/queue/entries/{id}/return", id), body, AccountRole.RECEPTIONIST), "MSG-39");
        }
        verifyNoInteractions(queue);
    }

    @Test void queueEndpointsRejectMalformedIdsAndMissingStageWithMsg39() throws Exception {
        expect400(get("/api/v1/queue/rooms/{id}", id).with(actor(AccountRole.RECEPTIONIST)), "MSG-39");
        expect400(get("/api/v1/queue/rooms/not-a-uuid").param("stage", "EXAM").with(actor(AccountRole.RECEPTIONIST)), "MSG-39");
        expect400(post("/api/v1/queue/entries/not-a-uuid/absence").with(actor(AccountRole.RECEPTIONIST)).with(csrf()), "MSG-39");
        expect400(get("/api/v1/queue/rooms/not-a-uuid/service-worklist").with(actor(AccountRole.RECEPTIONIST)), "MSG-39");
        verifyNoInteractions(queue, worklist);
    }

    @Test void walkInRejectsBadBodiesAndBadIdempotencyKeys() throws Exception {
        UUID a = UUID.randomUUID(), b = UUID.randomUUID(), c = UUID.randomUUID(), shift = UUID.randomUUID();
        String valid = "{\"patientProfileId\":\"" + a + "\",\"doctorProfileId\":\"" + b
                + "\",\"serviceId\":\"" + c + "\",\"shiftId\":\"" + shift
                + "\",\"startTime\":\"2026-12-10T09:00:00+07:00\"}";
        for (String body : List.of("{", "[]", "{}", "{\"patientProfileId\":\"not-a-uuid\",\"doctorProfileId\":\"" + b
                        + "\",\"serviceId\":\"" + c + "\",\"shiftId\":\"" + shift
                        + "\",\"startTime\":\"2026-12-10T09:00:00+07:00\"}",
                "{\"patientProfileId\":\"" + a + "\",\"doctorProfileId\":null,\"serviceId\":\"" + c
                        + "\",\"shiftId\":\"" + shift + "\",\"startTime\":\"2026-12-10T09:00:00+07:00\"}",
                valid.substring(0, valid.length() - 1) + ",\"unexpected\":1}")) {
            expect400(json(post("/api/v1/visits/walk-ins"), body, AccountRole.RECEPTIONIST).header("Idempotency-Key", "k1"),
                    "VALIDATION_FAILED");
        }
        expect400(json(post("/api/v1/visits/walk-ins"), valid, AccountRole.RECEPTIONIST), "VALIDATION_FAILED");
        expect400(json(post("/api/v1/visits/walk-ins"), valid, AccountRole.RECEPTIONIST).header("Idempotency-Key", " "),
                "VALIDATION_FAILED");
        expect400(json(post("/api/v1/visits/walk-ins"), valid, AccountRole.RECEPTIONIST)
                .header("Idempotency-Key", "k".repeat(129)), "VALIDATION_FAILED");
        verifyNoInteractions(createWalkIn);
    }

    @Test void visitRoomCreateAndUpdateRejectHostileBodiesWithMsg62() throws Exception {
        String uuids33 = String.join(",", Collections.nCopies(33, "\"" + UUID.randomUUID() + "\""));
        String caps33 = String.join(",", Collections.nCopies(33, "\"CAP\""));
        List<String> extras = List.of(",\"description\":\"" + "d".repeat(1001) + "\"", ",\"type\":\"NOPE\"",
                ",\"capabilities\":[\"lower\"]", ",\"capabilities\":[" + caps33 + "]",
                ",\"serviceIds\":[" + uuids33 + "]", ",\"serviceIds\":[null]", ",\"serviceIds\":[\"not-a-uuid\"]");
        for (String body : List.of("{", "[]", "{}", "{\"roomCode\":\"A 1\",\"displayLabel\":\"L\"}",
                "{\"roomCode\":\"" + "A".repeat(65) + "\",\"displayLabel\":\"L\"}",
                "{\"roomCode\":\"" + HUGE + "\",\"displayLabel\":\"L\"}",
                "{\"roomCode\":\"R1\",\"displayLabel\":\"" + "l".repeat(129) + "\"}",
                "{\"roomCode\":\"R1\",\"displayLabel\":\"\"}")) {
            expect400(json(post("/api/v1/admin/visit-rooms"), body, AccountRole.ADMIN), "MSG-62");
        }
        for (String extra : extras) {
            expect400(json(post("/api/v1/admin/visit-rooms"), "{\"roomCode\":\"R1\",\"displayLabel\":\"L\"" + extra + "}",
                    AccountRole.ADMIN), "MSG-62");
            // The update body has no "type" member, so that extra would be ignored (a valid update), not rejected.
            if (!extra.contains("\"type\"")) {
                expect400(json(put("/api/v1/admin/visit-rooms/{id}", id), "{\"displayLabel\":\"L\"" + extra + "}",
                        AccountRole.ADMIN), "MSG-62");
            }
        }
        expect400(json(put("/api/v1/admin/visit-rooms/{id}", id), "{\"displayLabel\":\"" + "l".repeat(129) + "\"}",
                AccountRole.ADMIN), "MSG-62");
        expect400(json(put("/api/v1/admin/visit-rooms/{id}", id), "{", AccountRole.ADMIN), "MSG-62");
        for (var request : List.of(get("/api/v1/admin/visit-rooms/not-a-uuid"), delete("/api/v1/admin/visit-rooms/not-a-uuid"),
                post("/api/v1/admin/visit-rooms/not-a-uuid/activation"))) {
            expect400(request.with(actor(AccountRole.ADMIN)).with(csrf()), "MSG-62");
        }
        verifyNoInteractions(rooms);
    }

    @Test void careAssignmentRejectsBadStepCodes() throws Exception {
        for (String body : List.of("{", "{}", "{\"stepCode\":\"\"}", "{\"stepCode\":\"abc\"}", "{\"stepCode\":\"A B\"}",
                "{\"stepCode\":\"" + HUGE + "\"}")) {
            expect400(json(post("/api/v1/visits/{id}/care-assignments", id), body, AccountRole.DOCTOR), "VALIDATION_FAILED");
            expect400(json(post("/api/v1/visits/{id}/care-assignments/{a}/extensions", id, UUID.randomUUID()), body,
                    AccountRole.DOCTOR), "VALIDATION_FAILED");
        }
        verifyNoInteractions(careAssignments);
    }

    @Test void transfersRejectBlankOverlongOrMistypedFieldsWithMsg39() throws Exception {
        for (String body : List.of("{", "{}", "{\"doctorProfileId\":\"" + UUID.randomUUID() + "\"}",
                "{\"doctorProfileId\":\"" + UUID.randomUUID() + "\",\"reason\":\" \"}",
                "{\"doctorProfileId\":\"" + UUID.randomUUID() + "\",\"reason\":\"" + "r".repeat(501) + "\"}",
                "{\"doctorProfileId\":\"not-a-uuid\",\"reason\":\"ok\"}")) {
            expect400(json(post("/api/v1/visits/{id}/attending-doctor-transfers", id), body, AccountRole.RECEPTIONIST), "MSG-39");
        }
        for (String body : List.of("{", "{}", "{\"newRoomId\":\"" + UUID.randomUUID() + "\"}",
                "{\"newRoomId\":\"" + UUID.randomUUID() + "\",\"reason\":\"" + HUGE + "\"}",
                "{\"newRoomId\":\"not-a-uuid\",\"reason\":\"ok\"}")) {
            expect400(json(post("/api/v1/service-orders/{id}/room-transfers", id), body, AccountRole.RECEPTIONIST), "MSG-39");
        }
        expect400(post("/api/v1/visits/not-a-uuid/returns").with(actor(AccountRole.RECEPTIONIST)).with(csrf()), "MSG-39");
        expect400(get("/api/v1/reception/patients/not-a-uuid/return-candidate").with(actor(AccountRole.RECEPTIONIST)), "MSG-39");
        verifyNoInteractions(doctorTransfers, roomTransfers, returns);
    }

    @Test void absurdOrFakeDatesAreRejectedOnTheQueueReads() throws Exception {
        for (String date : List.of("+999999999-12-31", "-999999999-01-01", "1999-12-31", "2201-01-01", "2026-02-30",
                "2026-13-01", "01/03/2026", "abc", HUGE)) {
            expect400(get("/api/v1/exam-queue").param("date", date).with(actor(AccountRole.RECEPTIONIST)),
                    "VALIDATION_FAILED");
            expect400(get("/api/v1/reception-queue").param("date", date).with(actor(AccountRole.RECEPTIONIST)),
                    "VALIDATION_FAILED");
        }
        verifyNoInteractions(examReads, receptionReads);
    }

    /** These two controllers were outside the visit advice, so a service-side rejection used to end as a 500. */
    @Test void visitListsMapServiceAndBindingRejectionsToTheVisitErrorBody() throws Exception {
        when(receptionVisits.list(any(), any(), any(), anyInt(), anyInt()))
                .thenThrow(new VisitOperationException("VALIDATION_FAILED"));
        for (String[] pair : new String[][] {{"page", "-1"}, {"size", "100000"}, {"status", "NOPE"},
                {"page", "abc"}, {"size", "99999999999999999999"}, {"patientId", "not-a-uuid"}}) {
            expect400(get("/api/v1/visits").param(pair[0], pair[1]).with(actor(AccountRole.RECEPTIONIST)), "VALIDATION_FAILED");
        }
        for (String[] pair : new String[][] {{"page", "abc"}, {"size", "99999999999999999999"}}) {
            expect400(get("/api/v1/me/visits/pages").param(pair[0], pair[1]).with(actor(AccountRole.PATIENT)),
                    "VALIDATION_FAILED");
        }
        for (String[] pair : new String[][] {{"when", "NOPE"}, {"page", "-1"}, {"size", "0"}, {"size", "101"},
                {"patientId", "not-a-uuid"}, {"patientId", HUGE}}) {
            mvc.perform(get("/api/v1/me/visits/pages").param(pair[0], pair[1]).with(actor(AccountRole.PATIENT)))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(myVisits);
    }

    @Test void malformedVisitAndRoomIdsAreBadRequests() throws Exception {
        expect400(get("/api/v1/visits/not-a-uuid/progress").with(actor(AccountRole.RECEPTIONIST)), "VALIDATION_FAILED");
        expect400(get("/api/v1/visits/not-a-uuid/exam-queue-entry").with(actor(AccountRole.RECEPTIONIST)), "VALIDATION_FAILED");
        expect400(get("/api/v1/staff/rooms/not-a-uuid").with(actor(AccountRole.ADMIN)), "VALIDATION_FAILED");
        expect400(post("/api/v1/visits/not-a-uuid/cancellation").with(actor(AccountRole.RECEPTIONIST)).with(csrf()),
                "VALIDATION_FAILED");
        expect400(post("/api/v1/visits/not-a-uuid/closure").with(actor(AccountRole.DOCTOR)).with(csrf()), "VALIDATION_FAILED");
        expect400(post("/api/v1/visits/not-a-uuid/completion").with(actor(AccountRole.DOCTOR)).with(csrf()), "VALIDATION_FAILED");
        verifyNoInteractions(receptionReads, examReads, staffRooms, lifecycle);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
