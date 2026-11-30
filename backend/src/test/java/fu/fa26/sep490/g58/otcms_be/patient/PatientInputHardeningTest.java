package fu.fa26.sep490.g58.otcms_be.patient;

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
import fu.fa26.sep490.g58.otcms_be.auth.service.ReceptionistAccountAccessService;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.patient.controller.CareRelationshipController;
import fu.fa26.sep490.g58.otcms_be.patient.controller.MyPatientProfileController;
import fu.fa26.sep490.g58.otcms_be.patient.controller.PatientMedicalHistoryController;
import fu.fa26.sep490.g58.otcms_be.patient.controller.PatientProfileController;
import fu.fa26.sep490.g58.otcms_be.patient.exception.CareRelationshipExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.patient.exception.MedicalHistoryExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.patient.exception.MyPatientProfileApiExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientProfileException;
import fu.fa26.sep490.g58.otcms_be.patient.exception.PatientProfileExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.patient.mapper.PatientProfileMapper;
import fu.fa26.sep490.g58.otcms_be.patient.service.DependentProfileService;
import fu.fa26.sep490.g58.otcms_be.patient.service.MyPatientProfileService;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientMedicalHistoryService;
import fu.fa26.sep490.g58.otcms_be.patient.service.PatientProfileService;
import fu.fa26.sep490.g58.otcms_be.patient.service.impl.PatientProfileServiceImpl;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Dữ liệu xấu gửi thẳng vào API hồ sơ bệnh nhân, người thân và tiền sử bệnh phải bị từ chối bằng 4xx
 * (không 5xx) và không chạm tới service. Chạy bằng MockMvc độc lập, không cần DB.
 */
class PatientInputHardeningTest {
    private static final String ROOT = "/api/v1/patient-profiles";
    private static final String HUGE = "A".repeat(100_000);
    private static final String VALID_BODY = "{\"fullName\":\"Nguyen An\",\"phone\":\"0912345678\","
            + "\"phoneOwnerType\":\"PATIENT\",\"dateOfBirth\":\"2000-01-02\",\"gender\":\"MALE\",\"address\":\"Hanoi\"}";

    private PatientProfileService profiles;
    private MyPatientProfileService myProfiles;
    private DependentProfileService dependents;
    private PatientMedicalHistoryService histories;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        profiles = mock(PatientProfileService.class);
        myProfiles = mock(MyPatientProfileService.class);
        dependents = mock(DependentProfileService.class);
        histories = mock(PatientMedicalHistoryService.class);
        mvc = MockMvcBuilders.standaloneSetup(new PatientProfileController(profiles, new PatientProfileMapper()),
                        new MyPatientProfileController(myProfiles, new PatientProfileMapper()),
                        new CareRelationshipController(dependents), new PatientMedicalHistoryController(histories))
                .setControllerAdvice(new PatientProfileExceptionHandler(), new MyPatientProfileApiExceptionHandler(),
                        new CareRelationshipExceptionHandler(), new MedicalHistoryExceptionHandler())
                // Không đăng nhập thì @AuthenticationPrincipal được giải thành null, không gây lỗi.
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    /** Receptionist walk-in profile: POST /api/v1/patient-profiles. */
    @ParameterizedTest
    @ValueSource(strings = {
            "{\"fullName\":",                                   // JSON hỏng
            "not json at all",
            "{}",                                               // thiếu trường bắt buộc
            "[]",                                               // sai kiểu gốc
            "{\"fullName\":{\"a\":1},\"phone\":\"0912345678\",\"phoneOwnerType\":\"PATIENT\","
                    + "\"dateOfBirth\":\"2000-01-02\",\"gender\":\"MALE\",\"address\":\"Hanoi\"}", // object vào ô chữ
            "{\"fullName\":\"Nguyen An\",\"phone\":\"0912345678\",\"phoneOwnerType\":\"PATIENT\","
                    + "\"dateOfBirth\":\"2026-13-45\",\"gender\":\"MALE\",\"address\":\"Hanoi\"}" // ngày ảo
            // Số nguyên vào ô ngày được Jackson hiểu là số ngày từ 1970 (thành một ngày hợp lệ): không phải lỗi.
    })
    void createWalkInRejectsMalformedBodies(String body) throws Exception {
        mvc.perform(post(ROOT).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-17"));
        verifyNoInteractions(profiles);
    }

    @ParameterizedTest
    @ValueSource(strings = {"fullName", "phone", "phoneOwnerType", "gender", "address", "nationalId",
            "identityDocumentType", "email", "emailOwnerType"})
    void createWalkInRejectsHugeStrings(String field) throws Exception {
        // Bỏ giá trị hợp lệ của chính trường đó rồi thêm chuỗi khổng lồ (không để khoá trùng).
        String base = VALID_BODY.replaceAll(",?\"" + field + "\":\"[^\"]*\"", "").replace("{,", "{");
        String body = base.replaceFirst("\\}$", ",\"" + field + "\":\"" + HUGE + "\"}");
        mvc.perform(post(ROOT).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-17"));
        verifyNoInteractions(profiles);
    }

    @Test
    void createWalkInRejectsNonJsonContentTypeWith415() throws Exception {
        mvc.perform(post(ROOT).contentType(MediaType.TEXT_PLAIN).content(VALID_BODY))
                .andExpect(status().isUnsupportedMediaType());
        verifyNoInteractions(profiles);
    }

    /** Receptionist update: PUT /api/v1/patient-profiles/{id}. */
    @Test
    void updateRejectsBadVersionAndBadPathId() throws Exception {
        String id = UUID.randomUUID().toString();
        String withVersion = VALID_BODY.replaceFirst("\\}$", ",\"version\":%s}");
        for (String version : new String[] {"-1", "\"abc\"", "99999999999999999999999", "null"}) {
            mvc.perform(put(ROOT + "/" + id).contentType(MediaType.APPLICATION_JSON)
                            .content(withVersion.formatted(version)))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(put(ROOT + "/not-a-uuid").contentType(MediaType.APPLICATION_JSON)
                        .content(withVersion.formatted("0")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-17"));
        verifyNoInteractions(profiles);
    }

    /** Query của lễ tân: thiếu tham số, sai kiểu số/ngày. */
    @Test
    void searchAndMatchesRejectMissingOrWrongTypedParameters() throws Exception {
        mvc.perform(get(ROOT)).andExpect(status().isBadRequest());
        mvc.perform(get(ROOT).param("query", "An").param("page", "abc")).andExpect(status().isBadRequest());
        mvc.perform(get(ROOT).param("query", "An").param("size", "99999999999")).andExpect(status().isBadRequest());
        mvc.perform(get(ROOT + "/matches").param("phone", "0912345678")).andExpect(status().isBadRequest());
        mvc.perform(get(ROOT + "/matches").param("phone", "0912345678").param("dateOfBirth", "2026-13-45"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(ROOT + "/not-a-uuid")).andExpect(status().isBadRequest());
        verifyNoInteractions(profiles);
    }

    /** page cực lớn làm offset JPA tràn int: service phải trả VALIDATION_FAILED chứ không để rơi xuống 500. */
    @Test
    void searchServiceRejectsExtremePageAndSize() {
        var service = new PatientProfileServiceImpl(mock(PatientProfileDirectory.class),
                mock(CoordinationGuardService.class), mock(ReceptionistAccountAccessService.class));
        for (int[] pageAndSize : new int[][] {{Integer.MAX_VALUE, 50}, {10_001, 20}, {0, 100_000}, {-1, 20}}) {
            var error = assertThrows(PatientProfileException.class,
                    () -> service.search("An", pageAndSize[0], pageAndSize[1]));
            assertEquals("VALIDATION_FAILED", error.getMessage());
        }
    }

    /** Bệnh nhân tự hoàn thành hồ sơ: POST /api/v1/me/patient-profile (lỗi trả MSG-08). */
    @ParameterizedTest
    @ValueSource(strings = {"{\"fullName\":", "{}", "[]", "\"text\"",
            "{\"fullName\":\"An\",\"phone\":\"0912345678\",\"dateOfBirth\":\"not-a-date\","
                    + "\"gender\":\"MALE\",\"address\":\"Hanoi\"}"})
    void ownProfileRejectsMalformedBodies(String body) throws Exception {
        mvc.perform(post("/api/v1/me/patient-profile").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-08"));
        verifyNoInteractions(myProfiles);
    }

    @Test
    void ownProfileRejectsHugeAddressAndNonJsonContentType() throws Exception {
        String body = "{\"fullName\":\"An\",\"phone\":\"0912345678\",\"dateOfBirth\":\"2000-01-02\","
                + "\"gender\":\"MALE\",\"address\":\"" + HUGE + "\"}";
        mvc.perform(post("/api/v1/me/patient-profile").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-08"));
        mvc.perform(put("/api/v1/me/patient-profile").contentType(MediaType.TEXT_PLAIN).content(body))
                .andExpect(status().isUnsupportedMediaType());
        verifyNoInteractions(myProfiles);
    }

    /** Người thân: thêm/sửa và xác minh OTP. */
    @Test
    void dependentEndpointsRejectBadBodiesParametersAndMediaType() throws Exception {
        String link = UUID.randomUUID().toString();
        mvc.perform(post("/api/v1/me/dependents").contentType(MediaType.APPLICATION_JSON).content("{\"fullName\":"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-17"));
        mvc.perform(post("/api/v1/me/dependents").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/me/dependents").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"An\",\"dateOfBirth\":\"2010-01-01\",\"gender\":\"MALE\","
                                + "\"relationship\":\"NOT_A_RELATION\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/me/dependents").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"" + HUGE + "\",\"dateOfBirth\":\"2010-01-01\",\"gender\":\"MALE\","
                                + "\"relationship\":\"CHILD\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-17"));
        mvc.perform(put("/api/v1/me/dependents/" + link).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"An\",\"dateOfBirth\":\"2010-01-01\",\"gender\":\"MALE\","
                                + "\"address\":\"" + HUGE + "\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-17"));
        // Chỉ các mã OTP xấu: mã hợp lệ (6 chữ số) sẽ chạm service giả.
        for (String code : new String[] {"12345", "1234567", "abcdef", HUGE}) {
            String json = "{\"code\":\"" + code + "\"}";
            mvc.perform(post("/api/v1/me/dependents/links/" + link + "/otp/verify")
                            .contentType(MediaType.APPLICATION_JSON).content(json))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(post("/api/v1/me/dependents/links/not-a-uuid/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"code\":\"123456\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/me/dependents").contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType());
        verifyNoInteractions(dependents);
    }

    /** Tiền sử bệnh: PUT /api/v1/patient-profiles/{id}/medical-history (lỗi trả MSG-20). */
    @Test
    void medicalHistoryRejectsHugeTextWrongTypesAndBadVersion() throws Exception {
        String url = ROOT + "/" + UUID.randomUUID() + "/medical-history";
        String template = "{\"conditions\":%s,\"allergies\":\"\",\"procedures\":\"\",\"injuries\":\"\","
                + "\"orthopedicHistory\":\"\",\"version\":%s}";
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON)
                        .content(template.formatted("\"" + HUGE + "\"", "0")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-20"));
        for (String conditions : new String[] {"123", "true", "{}", "[]", "null"}) {
            mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content(template.formatted(conditions, "0")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-20"));
        }
        for (String version : new String[] {"-1", "1.5", "\"1\"", "null", "99999999999999999999999"}) {
            mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content(template.formatted("\"ok\"", version)))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-20"));
        }
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON).content("{\"conditions\":"))
                .andExpect(status().isBadRequest());
        mvc.perform(put(url).contentType(MediaType.TEXT_PLAIN).content("x")).andExpect(status().isUnsupportedMediaType());
        mvc.perform(get(ROOT + "/not-a-uuid/medical-history")).andExpect(status().isBadRequest());
        verifyNoInteractions(histories);
    }
}
