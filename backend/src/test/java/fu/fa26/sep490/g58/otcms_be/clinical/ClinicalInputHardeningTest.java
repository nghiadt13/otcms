package fu.fa26.sep490.g58.otcms_be.clinical;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.AfterVisitAdviceController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.ClinicalExaminationController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.ClinicalImagingRequestController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.ClinicalPastMedicalRecordsController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.ClinicalPrescriptionController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.ClinicalRoundWorkflowController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.PatientPrescriptionController;
import fu.fa26.sep490.g58.otcms_be.clinical.controller.VisitAmendmentController;
import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.clinical.exception.ClinicalOperationException;
import fu.fa26.sep490.g58.otcms_be.clinical.security.ClinicalDoctorIdentityResolver;
import fu.fa26.sep490.g58.otcms_be.clinical.service.AfterVisitAdviceService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalExaminationService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalFollowUpDateRule;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalImagingRequestService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalPastMedicalRecordsService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalPrescriptionService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalQueryDateRule;
import fu.fa26.sep490.g58.otcms_be.clinical.service.ClinicalRoundWorkflowService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.PatientPrescriptionQueryService;
import fu.fa26.sep490.g58.otcms_be.clinical.service.resultsheet.ResultAmendmentService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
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

/**
 * Hostile-input checks for the clinical API: broken JSON, wrong types, missing fields, oversized strings and lists,
 * unknown enums and bad query parameters must end in 4xx with the module's error envelope, never in 5xx.
 */
@WebMvcTest({ClinicalExaminationController.class, AfterVisitAdviceController.class, ClinicalPrescriptionController.class,
        ClinicalImagingRequestController.class, ClinicalRoundWorkflowController.class, VisitAmendmentController.class,
        ClinicalPastMedicalRecordsController.class, PatientPrescriptionController.class})
@Import({SecurityConfig.class, ClinicalApiExceptionHandler.class, ClinicalDoctorIdentityResolver.class,
        CorrelationIdFilter.class, ClinicalInputHardeningTest.Fixture.class})
class ClinicalInputHardeningTest {
    @Autowired MockMvc mvc;
    @MockitoBean ClinicalExaminationService examinations;
    @MockitoBean AfterVisitAdviceService advice;
    @MockitoBean ClinicalPrescriptionService prescriptions;
    @MockitoBean ClinicalImagingRequestService imaging;
    @MockitoBean ClinicalRoundWorkflowService workflow;
    @MockitoBean ResultAmendmentService amendments;
    @MockitoBean ClinicalPastMedicalRecordsService history;
    @MockitoBean PatientPrescriptionQueryService patientPrescriptions;
    @MockitoBean DoctorProfileIdentityQueryService doctors;
    @MockitoBean JwtTokenService tokens;
    @MockitoBean AccountAccessService access;
    @MockitoBean AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean ProductionReadinessGateInterceptor productionReadinessGateInterceptor;

    private final UUID accountId = UUID.randomUUID(), doctorId = UUID.randomUUID(), visitId = UUID.randomUUID();
    private static final String ITEM = "{\"medicine\":\"Paracetamol\",\"dose\":\"1\",\"frequency\":\"2\",\"usage\":\"after meals\"}";

    @BeforeEach void setUp() {
        when(doctors.findDoctorProfileId(accountId)).thenReturn(Optional.of(doctorId));
    }

    // ---- examination / advice ----

    @Test void examinationRejectsBrokenOversizedAndWrongTypedBodies() throws Exception {
        String diagnosis = "{\"code\":\"M17.0\",\"type\":\"PRIMARY\"}";
        List<String> bodies = List.of(
                "{", "", "not json",
                "{\"diagnoses\":[{\"code\":\"M17.0\",\"type\":\"NOPE\"}]}",
                "{\"diagnoses\":[null]}",
                "{\"reasonForVisit\":\"" + "x".repeat(100_000) + "\"}",
                "{\"symptoms\":\"" + "x".repeat(2_001) + "\"}",
                "{\"injuryMechanism\":\"" + "x".repeat(20_001) + "\"}",
                "{\"injuryDescription\":\"" + "x".repeat(100_000) + "\"}",
                "{\"diagnoses\":[{\"code\":\"" + "M".repeat(33) + "\",\"type\":\"PRIMARY\"}]}",
                "{\"diagnoses\":[" + String.join(",", Collections.nCopies(51, diagnosis)) + "]}",
                "{\"treatmentDirections\":[" + String.join(",", Collections.nCopies(21, "\"HOME_CARE\"")) + "]}");
        for (String body : bodies) {
            for (MockHttpServletRequestBuilder builder : List.of(put(examPath()), post(examPath() + "/completion"))) {
                mvc.perform(builder.with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("application/json").content(body))
                        .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
            }
        }
        verifyNoInteractions(examinations);
    }

    @Test void examinationWrongMediaTypeAndPathAreClientErrors() throws Exception {
        mvc.perform(put("/api/v1/visits/not-a-uuid/examination").with(actor(AccountRole.DOCTOR)).with(csrf())
                .contentType("application/json").content("{}")).andExpect(status().isBadRequest());
        mvc.perform(put(examPath()).with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("text/plain").content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(examinations);
    }

    @Test void adviceRejectsBrokenOversizedAndImpossibleDates() throws Exception {
        for (String body : List.of("{", "{\"followUpDate\":\"2026-02-30\"}", "{\"followUpDate\":\"not-a-date\"}",
                "{\"followUpIndicated\":\"maybe\"}", "{\"homeCareAdvice\":\"" + "x".repeat(100_000) + "\"}")) {
            mvc.perform(put(advicePath()).with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(advice);
    }

    // ---- prescription ----

    @Test void prescriptionRejectsOversizedListsStringsAndBadVersions() throws Exception {
        for (String body : List.of(
                "{\"version\":0,\"items\":[" + String.join(",", Collections.nCopies(101, ITEM)) + "]}",
                "{\"version\":0,\"items\":[{\"medicine\":\"" + "m".repeat(100_000) + "\",\"dose\":\"1\",\"frequency\":\"1\",\"usage\":\"u\"}]}",
                "{\"version\":0,\"items\":[{\"medicine\":\"A\",\"dose\":\"1\",\"frequency\":\"1\",\"usage\":\"" + "u".repeat(100_000) + "\"}]}",
                "{\"version\":-5,\"items\":[" + ITEM + "]}",
                "{\"version\":\"abc\",\"items\":[" + ITEM + "]}",
                "{\"version\":99999999999999999999999,\"items\":[" + ITEM + "]}",
                "{\"version\":0}", "{")) {
            mvc.perform(put(prescriptionPath()).with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(prescriptions);
    }

    // ---- imaging request ----

    @Test void imagingRequestRejectsHostileBodies() throws Exception {
        String order = "{\"serviceId\":\"" + UUID.randomUUID() + "\",\"clinicalReason\":\"r\",\"bodyArea\":\"KNEE\"}";
        for (String body : List.of(
                "{\"patientConsentConfirmed\":true,\"orders\":[" + String.join(",", Collections.nCopies(51, order)) + "]}",
                "{\"patientConsentConfirmed\":true,\"orders\":[{\"serviceId\":\"" + UUID.randomUUID() + "\",\"clinicalReason\":\""
                        + "r".repeat(100_000) + "\",\"bodyArea\":\"KNEE\"}]}",
                "{\"patientConsentConfirmed\":true,\"orders\":[{\"serviceId\":\"" + UUID.randomUUID()
                        + "\",\"clinicalReason\":\"r\",\"bodyArea\":\"" + "b".repeat(256) + "\"}]}",
                "{\"patientConsentConfirmed\":true,\"orders\":[{\"serviceId\":\"" + UUID.randomUUID()
                        + "\",\"clinicalReason\":\"r\",\"bodyArea\":\"KNEE\",\"instructions\":\"" + "i".repeat(100_000) + "\"}]}",
                "{\"patientConsentConfirmed\":false,\"orders\":[" + order + "]}",
                "{\"orders\":[" + order + "]}",
                "{\"patientConsentConfirmed\":\"yes\",\"orders\":[" + order + "]}",
                "{\"patientConsentConfirmed\":true,\"orders\":[{\"serviceId\":\"not-a-uuid\",\"clinicalReason\":\"r\",\"bodyArea\":\"K\"}]}")) {
            mvc.perform(post("/api/v1/visits/" + visitId + "/imaging-requests").header("Idempotency-Key", "key")
                    .with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(imaging);
    }

    // ---- amendment ----

    @Test void amendmentBoundsLargeReasonAndPrescriptionButLetServiceJudgeBusinessLimit() throws Exception {
        String items = String.join(",", Collections.nCopies(101, ITEM));
        for (String body : List.of(
                "{\"advice\":{\"homeCareAdvice\":\"x\"},\"reason\":\"" + "r".repeat(100_000) + "\"}",
                "{\"prescription\":{\"items\":[" + items + "]},\"reason\":\"ok\"}",
                "{\"examination\":{\"diagnoses\":[{\"code\":\"M17.0\",\"type\":\"BAD\"}]},\"reason\":\"ok\"}",
                "{")) {
            mvc.perform(post(amendmentPath()).with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(amendments);
        // 2001..20000 characters pass the transport cap so that the service keeps returning its own MSG-39.
        when(amendments.amend(any(), eq(visitId), any())).thenThrow(new ClinicalOperationException("MSG-39"));
        mvc.perform(post(amendmentPath()).with(actor(AccountRole.DOCTOR)).with(csrf()).contentType("application/json")
                .content("{\"advice\":{\"homeCareAdvice\":\"x\"},\"reason\":\"" + "r".repeat(3_000) + "\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-39"));
    }

    // ---- reception queue / dispatch ----

    @Test void missingOrMalformedRequestParametersAreClientErrorsNotServerErrors() throws Exception {
        String batch = "/api/v1/reception/clinical-service-orders/eligible-imaging-rooms";
        mvc.perform(get(batch).with(actor(AccountRole.RECEPTIONIST)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(get(batch).param("serviceOrderIds", "not-a-uuid").with(actor(AccountRole.RECEPTIONIST)))
                .andExpect(status().isBadRequest());
        for (String params : List.of("abc", "9999999999999999999")) {
            mvc.perform(get("/api/v1/reception/clinical-ordering-rounds").param("page", params).with(actor(AccountRole.RECEPTIONIST)))
                    .andExpect(status().isBadRequest());
            mvc.perform(get("/api/v1/reception/clinical-ordering-rounds").param("size", params).with(actor(AccountRole.RECEPTIONIST)))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(workflow);
    }

    @Test void dispatchRejectsEmptyOversizedAndBrokenAssignments() throws Exception {
        String assignment = "{\"serviceOrderId\":\"" + UUID.randomUUID() + "\",\"roomId\":\"" + UUID.randomUUID() + "\"}";
        for (String body : List.of("{\"assignments\":[]}", "{}", "{",
                "{\"assignments\":[" + String.join(",", Collections.nCopies(201, assignment)) + "]}",
                "{\"assignments\":[{\"serviceOrderId\":\"x\",\"roomId\":\"y\"}]}")) {
            mvc.perform(post("/api/v1/reception/clinical-ordering-rounds/" + UUID.randomUUID() + "/imaging-dispatch")
                    .with(actor(AccountRole.RECEPTIONIST)).with(csrf()).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(workflow);
    }

    // ---- read endpoints with paging ----

    @Test void pastMedicalRecordsRejectsBadPagingAndDates() throws Exception {
        String path = "/api/v1/visits/" + visitId + "/past-medical-records";
        mvc.perform(get(path).param("page", "abc").with(actor(AccountRole.DOCTOR))).andExpect(status().isBadRequest());
        mvc.perform(get(path).param("size", "1e9").with(actor(AccountRole.DOCTOR))).andExpect(status().isBadRequest());
        mvc.perform(get(path).param("date", "2026-13-45").with(actor(AccountRole.DOCTOR))).andExpect(status().isBadRequest());
        mvc.perform(get(path).param("date", "999999999-12-31").with(actor(AccountRole.DOCTOR))).andExpect(status().isBadRequest());
        verifyNoInteractions(history);
    }

    @Test void patientPrescriptionListRejectsBadQueryTypes() throws Exception {
        for (String[] param : new String[][] {{"page", "abc"}, {"size", "99999999999"}, {"patientId", "not-a-uuid"}}) {
            mvc.perform(get("/api/v1/prescriptions").param(param[0], param[1]).with(actor(AccountRole.PATIENT)))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        mvc.perform(get("/api/v1/prescriptions/not-a-uuid").with(actor(AccountRole.PATIENT))).andExpect(status().isBadRequest());
        verifyNoInteractions(patientPrescriptions);
    }

    // ---- shared rules added for hostile dates ----

    @Test void followUpDateRuleRejectsPastAndAbsurdFutureDatesButAcceptsNearOnes() {
        Instant now = Instant.parse("2026-11-30T03:00:00Z");
        assertDoesNotThrow(() -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(LocalDate.of(2026, 12, 15), null, now));
        assertDoesNotThrow(() -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(LocalDate.of(2031, 11, 30), null, now));
        for (LocalDate bad : List.of(LocalDate.of(2026, 11, 29), LocalDate.of(2032, 1, 1), LocalDate.of(9999, 12, 31),
                LocalDate.MAX)) {
            var error = assertThrows(ClinicalOperationException.class,
                    () -> ClinicalFollowUpDateRule.requireNotPastWhenChanged(bad, null, now));
            assertEquals("MSG-39", error.code());
        }
    }

    @Test void queryDateRuleRejectsImpossibleFilterDates() {
        assertDoesNotThrow(() -> ClinicalQueryDateRule.requireSane(null));
        assertDoesNotThrow(() -> ClinicalQueryDateRule.requireSane(LocalDate.of(2026, 11, 30)));
        for (LocalDate bad : List.of(LocalDate.MAX, LocalDate.MIN, LocalDate.of(1800, 1, 1), LocalDate.of(9999, 1, 1))) {
            assertEquals("MSG-39", assertThrows(ClinicalOperationException.class, () -> ClinicalQueryDateRule.requireSane(bad)).code());
        }
    }

    private String examPath() { return "/api/v1/visits/" + visitId + "/examination"; }
    private String advicePath() { return "/api/v1/visits/" + visitId + "/after-visit-advice"; }
    private String prescriptionPath() { return "/api/v1/visits/" + visitId + "/prescription"; }
    private String amendmentPath() { return "/api/v1/visits/" + visitId + "/amendments"; }

    private RequestPostProcessor actor(AccountRole role) {
        return authentication(new UsernamePasswordAuthenticationToken(new AuthenticatedAccount(accountId, role, null),
                null, List.of(new SimpleGrantedAuthority("ROLE_" + role.name()))));
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
