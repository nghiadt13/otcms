package fu.fa26.sep490.g58.otcms_be.review;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import fu.fa26.sep490.g58.otcms_be.patient.service.DependentProfileService;
import fu.fa26.sep490.g58.otcms_be.review.controller.AdminReviewController;
import fu.fa26.sep490.g58.otcms_be.review.controller.PatientReviewController;
import fu.fa26.sep490.g58.otcms_be.review.controller.PublicReviewController;
import fu.fa26.sep490.g58.otcms_be.review.exception.ReviewApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.review.exception.ReviewOperationException;
import fu.fa26.sep490.g58.otcms_be.review.repository.PatientReviewRepository;
import fu.fa26.sep490.g58.otcms_be.review.service.OwnPatientProfileService;
import fu.fa26.sep490.g58.otcms_be.review.service.ReviewService;
import fu.fa26.sep490.g58.otcms_be.review.service.impl.ReviewServiceImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitReviewSourceService;
import java.time.Clock;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Dữ liệu xấu gửi thẳng vào API đánh giá (bệnh nhân gửi, quản trị duyệt/trả lời, công khai) phải bị từ chối
 * bằng 4xx với mã MSG-54/MSG-57 và không chạm service. MockMvc độc lập, không cần DB.
 */
class ReviewInputHardeningTest {
    private static final String VISIT = "11111111-1111-1111-1111-111111111111";

    private ReviewService service;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        service = mock(ReviewService.class);
        mvc = MockMvcBuilders.standaloneSetup(new PatientReviewController(service), new AdminReviewController(service),
                        new PublicReviewController(service))
                .setControllerAdvice(new ReviewApiExceptionHandler())
                // Không đăng nhập thì @AuthenticationPrincipal được giải thành null; mọi ca ở đây hỏng trước khi dùng nó.
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    /** POST /api/v1/reviews: JSON hỏng, sai kiểu rating/text/visitId, số tràn int. */
    @ParameterizedTest
    @ValueSource(strings = {
            "{\"visitId\":",
            "not json",
            "[]",
            "{\"visitId\":\"not-a-uuid\",\"rating\":5,\"text\":\"Rất hài lòng với dịch vụ\"}",
            "{\"visitId\":123,\"rating\":5,\"text\":\"Rất hài lòng với dịch vụ\"}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":\"5\",\"text\":\"Rất hài lòng với dịch vụ\"}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":5.5,\"text\":\"Rất hài lòng với dịch vụ\"}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":99999999999999999999,\"text\":\"Rất hài lòng với dịch vụ\"}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":true,\"text\":\"Rất hài lòng với dịch vụ\"}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":5,\"text\":12345}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":5,\"text\":{\"a\":1}}",
            "{\"visitId\":\"" + VISIT + "\",\"rating\":5,\"text\":[\"x\"]}"
    })
    void submitRejectsMalformedBodies(String body) throws Exception {
        mvc.perform(post("/api/v1/reviews").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-57"));
        verifyNoInteractions(service);
    }

    @Test
    void reviewWritesRejectNonJsonContentTypeWith415() throws Exception {
        mvc.perform(post("/api/v1/reviews").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType()).andExpect(jsonPath("$.error.code").value("MSG-57"));
        mvc.perform(put("/api/v1/admin/reviews/" + VISIT + "/reply").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType()).andExpect(jsonPath("$.error.code").value("MSG-57"));
        verifyNoInteractions(service);
    }

    /** PUT /api/v1/admin/reviews/{id}/reply: id sai kiểu, text sai kiểu, JSON hỏng. */
    @Test
    void replyRejectsBadIdAndBodies() throws Exception {
        mvc.perform(put("/api/v1/admin/reviews/not-a-uuid/reply").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\":\"ok\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        for (String body : new String[] {"{\"text\":", "{\"text\":123}", "{\"text\":true}", "{\"text\":{}}", "[]"}) {
            mvc.perform(put("/api/v1/admin/reviews/" + VISIT + "/reply").contentType(MediaType.APPLICATION_JSON)
                            .content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-57"));
        }
        verifyNoInteractions(service);
    }

    @Test
    void moderationAndDetailRejectBadIds() throws Exception {
        mvc.perform(get("/api/v1/admin/reviews/not-a-uuid")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MSG-54"));
        for (String action : new String[] {"approve", "hide", "unhide"}) {
            mvc.perform(post("/api/v1/admin/reviews/not-a-uuid/" + action)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        verifyNoInteractions(service);
    }

    /** Phân trang/lọc của admin, bệnh nhân và công khai: sai kiểu, tràn int, trang/size ngoài khoảng. */
    @Test
    void listEndpointsRejectBadQueryParameters() throws Exception {
        String[][] admin = {{"rating", "abc"}, {"rating", "99999999999"}, {"replied", "maybe"},
                {"from", "2026-13-45"}, {"to", "yesterday"}, {"page", "abc"}, {"page", "99999999999"},
                {"size", "abc"}, {"size", "99999999999"}};
        for (String[] param : admin) {
            mvc.perform(get("/api/v1/admin/reviews").param(param[0], param[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        for (String[] param : new String[][] {{"page", "abc"}, {"size", "99999999999"}}) {
            mvc.perform(get("/api/v1/public/reviews").param(param[0], param[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        for (String url : new String[] {"/api/v1/me/reviews", "/api/v1/me/reviews/eligible-visits"}) {
            String[][] bad = {{"page", "-1"}, {"page", "100001"}, {"page", "2147483647"}, {"page", "abc"},
                    {"size", "0"}, {"size", "100000"}, {"size", "-3"}, {"size", "abc"}};
            for (String[] param : bad) {
                mvc.perform(get(url).param(param[0], param[1]))
                        .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
            }
        }
        verifyNoInteractions(service);
    }

    /** Bộ lọc ngày ảo (năm ngoài 1900-2200) vượt miền timestamp của DB: service trả MSG-54 thay vì 500. */
    @Test
    void adminListRejectsAbsurdDateFilters() {
        var real = new ReviewServiceImpl(mock(PatientReviewRepository.class), mock(AuditLogWriter.class),
                mock(OwnPatientProfileService.class), mock(PatientProfileDirectory.class),
                mock(VisitReviewSourceService.class), Clock.systemUTC(), source -> source,
                mock(NotificationPublisher.class), mock(DependentProfileService.class));
        for (LocalDate[] range : new LocalDate[][] {
                {LocalDate.parse("+999999999-12-31"), null}, {null, LocalDate.parse("+999999998-01-01")},
                {LocalDate.parse("-999999999-01-01"), null}, {LocalDate.of(1899, 12, 31), null},
                {null, LocalDate.of(2201, 1, 1)}}) {
            var error = assertThrows(ReviewOperationException.class,
                    () -> real.list(null, null, null, range[0], range[1], 0, 20, null));
            assertEquals(400, error.status());
            assertEquals("MSG-54", error.code());
        }
    }
}
