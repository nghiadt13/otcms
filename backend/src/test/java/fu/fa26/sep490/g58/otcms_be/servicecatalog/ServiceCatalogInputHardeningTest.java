package fu.fa26.sep490.g58.otcms_be.servicecatalog;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.controller.ClinicServiceController;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.mapper.ClinicServiceMapper;
import fu.fa26.sep490.g58.otcms_be.servicecatalog.service.*;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Hostile bodies, ids and query values on the service catalog: always 4xx with the module's error body, never 5xx. */
@WebMvcTest(ClinicServiceController.class)
@Import({SecurityConfig.class, ServiceCatalogInputHardeningTest.Fixture.class})
class ServiceCatalogInputHardeningTest {
    @Autowired private MockMvc mvc;
    @MockitoBean private AuditClinicServiceMutation auditMutation;
    @MockitoBean private GetClinicServiceCatalogService catalog;
    @MockitoBean private CreateClinicServiceService create;
    @MockitoBean private UpdateClinicServiceService update;
    @MockitoBean private ActivateClinicServiceService activate;
    @MockitoBean private DeactivateClinicServiceService deactivate;
    @MockitoBean private ManageDoctorServiceAssignmentsService assignments;
    @MockitoBean private ClinicServiceMapper mapper;
    @MockitoBean private JwtTokenService tokens;
    @MockitoBean private AccountAccessService access;
    @MockitoBean private AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean private PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean private ProductionReadinessGateInterceptor productionReadinessGateInterceptor;
    private final String base = "/api/v1/admin/clinic-services";
    private final UUID id = UUID.randomUUID();

    /** A service body with the four required fields given as raw JSON literals, plus optional extra members. */
    private static String body(String name, String price, String duration, String buffer, String extra) {
        return "{\"name\":" + name + ",\"price\":" + price + ",\"durationMinutes\":" + duration
                + ",\"bufferMinutes\":" + buffer + (extra.isEmpty() ? "" : "," + extra) + "}";
    }

    private static List<String> badServiceBodies() {
        String ok = "\"Kham\"";
        String indicator = "{\"name\":\"a\",\"unit\":\"g\",\"refMale\":{\"min\":1,\"max\":2},\"refFemale\":{\"min\":1,\"max\":2}}";
        return List.of("{", "[]", "\"x\"", "{}",
                body("\"" + "a".repeat(100_000) + "\"", "100000", "30", "5", ""), body("\"\"", "100000", "30", "5", ""),
                body("null", "100000", "30", "5", ""),
                body(ok, "-1", "30", "5", ""), body(ok, "0", "30", "5", ""), body(ok, "0.5", "30", "5", ""),
                body(ok, "1e30", "30", "5", ""), body(ok, "\"abc\"", "30", "5", ""),
                body(ok, "99999999999999999999", "30", "5", ""), body(ok, "null", "30", "5", ""),
                body(ok, "100000", "0", "5", ""), body(ok, "100000", "481", "5", ""), body(ok, "100000", "-5", "5", ""),
                body(ok, "100000", "99999999999", "5", ""), body(ok, "100000", "\"abc\"", "5", ""),
                body(ok, "100000", "30", "-1", ""), body(ok, "100000", "30", "121", ""),
                body(ok, "100000", "30", "99999999999", ""),
                body(ok, "100000", "30", "5", "\"type\":\"NOPE\""),
                body(ok, "100000", "30", "5", "\"onlineBookable\":\"maybe\""),
                body(ok, "100000", "30", "5", "\"description\":\"" + "d".repeat(100_000) + "\""),
                body(ok, "100000", "30", "5", "\"patientNote\":\"" + "n".repeat(100_000) + "\""),
                body(ok, "100000", "30", "5", "\"modality\":\"" + "m".repeat(100_000) + "\""),
                body(ok, "100000", "30", "5",
                        "\"indicators\":[" + String.join(",", Collections.nCopies(101, indicator)) + "]"));
    }

    @Test void createRejectsEveryHostileBodyWithMsg66() throws Exception {
        for (String json : badServiceBodies()) {
            mvc.perform(post(base).with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(json))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-66"));
        }
        verifyNoInteractions(create, auditMutation);
    }

    @Test void updateRejectsEveryHostileBodyWithMsg66() throws Exception {
        for (String json : badServiceBodies()) {
            mvc.perform(put(base + "/" + id).with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(json))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-66"));
        }
        verifyNoInteractions(update, auditMutation);
    }

    @Test void malformedServiceIdIsNotFoundOnUpdateAndDeleteAndBadRequestOnRead() throws Exception {
        String valid = body("\"Kham\"", "100000", "30", "5", "");
        for (String bad : List.of("not-a-uuid", "1", "a".repeat(5000))) {
            mvc.perform(put(base + "/" + bad).with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(valid))
                    .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("MSG-50"));
            mvc.perform(delete(base + "/" + bad).with(user("admin").roles("ADMIN")).with(csrf()))
                    .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("MSG-50"));
            mvc.perform(get(base + "/" + bad).with(user("admin").roles("ADMIN")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(update, deactivate, auditMutation);
    }

    @Test void pageListRejectsBadPagingTypesAndOverlongSearch() throws Exception {
        for (String[] pair : new String[][] {{"page", "-1"}, {"size", "0"}, {"size", "101"}, {"size", "100000"},
                {"page", "abc"}, {"size", "abc"}, {"page", "99999999999999999999"}, {"active", "maybe"},
                {"q", "q".repeat(100_000)}}) {
            mvc.perform(get(base + "/page").with(user("admin").roles("ADMIN")).param(pair[0], pair[1]))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(mapper);
    }

    @Test void roomOptionsRejectsUnknownTypeAndFlag() throws Exception {
        mvc.perform(get(base + "/room-options").with(user("admin").roles("ADMIN")).param("type", "NOPE"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(get(base + "/room-options").with(user("admin").roles("ADMIN")).param("includeInactive", "maybe"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test void doctorAssignmentRejectsBrokenOrMissingDoctorId() throws Exception {
        for (String json : List.of("{", "[]", "{}", "{\"doctorProfileId\":null}", "{\"doctorProfileId\":\"not-a-uuid\"}",
                "{\"doctorProfileId\":\"" + "a".repeat(100_000) + "\"}")) {
            mvc.perform(post(base + "/" + id + "/doctor-assignments").with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(json))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        }
        verifyNoInteractions(assignments);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
