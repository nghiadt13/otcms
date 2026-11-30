package fu.fa26.sep490.g58.otcms_be.content;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import fu.fa26.sep490.g58.otcms_be.appointment.config.AppointmentWebConfiguration;
import fu.fa26.sep490.g58.otcms_be.appointment.web.PublicRequestRateLimitInterceptor;
import fu.fa26.sep490.g58.otcms_be.auth.security.JwtTokenService;
import fu.fa26.sep490.g58.otcms_be.auth.service.AccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.web.ProductionReadinessGateInterceptor;
import fu.fa26.sep490.g58.otcms_be.config.SecurityConfig;
import fu.fa26.sep490.g58.otcms_be.config.SessionSecurityProperties;
import fu.fa26.sep490.g58.otcms_be.content.controller.AdminAnnouncementController;
import fu.fa26.sep490.g58.otcms_be.content.controller.AdminWebsiteContentController;
import fu.fa26.sep490.g58.otcms_be.content.controller.PatientAnnouncementController;
import fu.fa26.sep490.g58.otcms_be.content.controller.PublicClinicContentController;
import fu.fa26.sep490.g58.otcms_be.content.exception.ContentOperationException;
import fu.fa26.sep490.g58.otcms_be.content.mapper.ClinicContentDtoMapper;
import fu.fa26.sep490.g58.otcms_be.content.service.ClinicContentService;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Hostile bodies, paging values and ids on the content endpoints: always 4xx with a MSG code, never a 5xx. */
@WebMvcTest({AdminWebsiteContentController.class, AdminAnnouncementController.class,
        PublicClinicContentController.class, PatientAnnouncementController.class})
@Import({ClinicContentDtoMapper.class, SecurityConfig.class, ContentInputHardeningTest.Fixture.class})
class ContentInputHardeningTest {
    @Autowired private MockMvc mvc;
    @MockitoBean private ClinicContentService content;
    @MockitoBean private JwtTokenService tokens;
    @MockitoBean private AccountAccessService access;
    @MockitoBean private AppointmentWebConfiguration appointmentWebConfiguration;
    @MockitoBean private PublicRequestRateLimitInterceptor publicRequestRateLimitInterceptor;
    @MockitoBean private ProductionReadinessGateInterceptor productionReadinessGateInterceptor;

    @Test void websiteContentBodiesThatAreBrokenMissingOrOverlongAreMsg69() throws Exception {
        String huge = "x".repeat(100_000);
        for (String json : List.of("{", "[]", "{}",
                "{\"type\":\"ABOUT_PAGE\",\"title\":null,\"body\":\"b\"}",
                "{\"type\":\"ABOUT_PAGE\",\"title\":\"" + huge + "\",\"body\":\"b\"}",
                "{\"type\":\"" + huge + "\",\"title\":\"t\",\"body\":\"b\"}",
                "{\"type\":\"HEALTH_ARTICLE\",\"title\":\"t\",\"body\":\"b\",\"imageUrl\":\"" + huge + "\"}")) {
            mvc.perform(post("/api/v1/admin/website-contents").with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(json))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-69"));
            mvc.perform(put("/api/v1/admin/website-contents/" + java.util.UUID.randomUUID())
                            .with(user("admin").roles("ADMIN")).with(csrf()).contentType("application/json").content(json))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-69"));
        }
        verifyNoInteractions(content);
    }

    @Test void announcementBodiesThatAreBrokenMissingOrOverlongAreMsg71() throws Exception {
        String huge = "x".repeat(100_000);
        String eleven = String.join(",", Collections.nCopies(11, "\"IN_APP\""));
        for (String json : List.of("{", "[]", "{}", "{\"title\":null,\"body\":\"b\",\"audience\":\"PUBLIC\",\"channels\":[\"IN_APP\"]}",
                "{\"title\":\"t\",\"body\":\"b\",\"audience\":\"PUBLIC\"}",
                "{\"title\":\"" + huge + "\",\"body\":\"b\",\"audience\":\"PUBLIC\",\"channels\":[\"IN_APP\"]}",
                "{\"title\":\"t\",\"body\":\"" + huge + huge + huge + "\",\"audience\":\"PUBLIC\",\"channels\":[\"IN_APP\"]}",
                "{\"title\":\"t\",\"body\":\"b\",\"audience\":\"" + huge + "\",\"channels\":[\"IN_APP\"]}",
                "{\"title\":\"t\",\"body\":\"b\",\"audience\":\"PUBLIC\",\"channels\":[" + eleven + "]}")) {
            mvc.perform(post("/api/v1/admin/announcements").with(user("admin").roles("ADMIN")).with(csrf())
                            .contentType("application/json").content(json))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-71"));
        }
        verifyNoInteractions(content);
    }

    @Test void wrongTypedPagingIsMsg54OnEveryListEndpoint() throws Exception {
        for (String path : List.of("/api/v1/admin/website-contents", "/api/v1/admin/announcements",
                "/api/v1/public/articles", "/api/v1/public/announcements")) {
            for (String[] pair : new String[][] {{"page", "abc"}, {"size", "abc"}, {"page", "99999999999999999999"},
                    {"size", "99999999999999999999"}}) {
                mvc.perform(get(path).with(user("admin").roles("ADMIN")).param(pair[0], pair[1]))
                        .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
            }
        }
        verifyNoInteractions(content);
    }

    /** The patient list used to leave the service's MSG-54 unhandled (a 500); it now answers 400 like the others. */
    @Test void patientAnnouncementsMapBadPagingToMsg54() throws Exception {
        when(content.patientAnnouncements(anyInt(), anyInt()))
                .thenThrow(new ContentOperationException(ContentOperationException.Reason.INVALID_CRITERIA));
        mvc.perform(get("/api/v1/me/announcements").with(user("patient").roles("PATIENT")).param("page", "-1"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        mvc.perform(get("/api/v1/me/announcements").with(user("patient").roles("PATIENT")).param("size", "100000"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        mvc.perform(get("/api/v1/me/announcements").with(user("patient").roles("PATIENT")).param("page", "abc"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
    }

    @Test void malformedIdsAreNotFoundWithMsg50() throws Exception {
        for (String bad : List.of("not-a-uuid", "1", "a".repeat(5000))) {
            mvc.perform(get("/api/v1/public/articles/" + bad)).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.error.code").value("MSG-50"));
            mvc.perform(get("/api/v1/public/announcements/" + bad)).andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.error.code").value("MSG-50"));
            mvc.perform(get("/api/v1/admin/announcements/" + bad).with(user("admin").roles("ADMIN")))
                    .andExpect(status().isNotFound()).andExpect(jsonPath("$.error.code").value("MSG-50"));
        }
        verifyNoInteractions(content);
    }

    @Test void uploadWithoutFilePartIsMsg69() throws Exception {
        mvc.perform(multipart("/api/v1/admin/website-contents/images").with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-69"));
        verifyNoInteractions(content);
    }

    @TestConfiguration @EnableWebSecurity @EnableConfigurationProperties(SessionSecurityProperties.class)
    static class Fixture { }
}
