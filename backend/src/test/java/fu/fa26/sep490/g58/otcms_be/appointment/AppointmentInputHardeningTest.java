package fu.fa26.sep490.g58.otcms_be.appointment;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import fu.fa26.sep490.g58.otcms_be.appointment.controller.AdminAppointmentQueryController;
import fu.fa26.sep490.g58.otcms_be.appointment.controller.AppointmentArrivalController;
import fu.fa26.sep490.g58.otcms_be.appointment.controller.AppointmentAvailabilityController;
import fu.fa26.sep490.g58.otcms_be.appointment.controller.AppointmentBookingController;
import fu.fa26.sep490.g58.otcms_be.appointment.controller.AppointmentQueryController;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentAvailabilityExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentBookingExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.appointment.exception.AppointmentQueryExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentArrivalApplicationService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentRescheduleCountQueryService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CancelAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CheckInAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.ClinicArrivalProofService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.CreateAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAdminAppointmentsService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAppointmentAvailabilityService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAppointmentChangeAvailabilityService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.GetAppointmentsService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.MarkAppointmentNoShowService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.ReassignAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.RescheduleAppointmentService;
import fu.fa26.sep490.g58.otcms_be.appointment.service.UpdateAppointmentStatusService;
import fu.fa26.sep490.g58.otcms_be.billing.service.AppointmentInvoicePaidStatusQueryService;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import java.time.Clock;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

/**
 * Dữ liệu xấu gửi thẳng vào API lịch hẹn (đặt/đổi/huỷ/check-in/đến, truy vấn, khung giờ trống) phải bị
 * từ chối bằng 4xx với mã MSG của module và không chạm service. MockMvc độc lập, service giả, không cần DB.
 */
class AppointmentInputHardeningTest {
    private static final String HUGE = "A".repeat(100_000);
    private static final String UUID_A = "11111111-1111-1111-1111-111111111111";
    private static final String UUID_B = "22222222-2222-2222-2222-222222222222";
    private static final String START = "2026-10-21T10:00:00+07:00";
    private static final String BOOKINGS = "/api/v1/appointments";

    private CreateAppointmentService create;
    private RescheduleAppointmentService reschedule;
    private CancelAppointmentService cancel;
    private ReassignAppointmentService reassign;
    private CheckInAppointmentService checkIn;
    private MarkAppointmentNoShowService noShow;
    private UpdateAppointmentStatusService updateStatus;
    private AppointmentArrivalApplicationService arrivals;
    private GetAppointmentsService getAppointments;
    private GetAdminAppointmentsService getAdminAppointments;
    private GetAppointmentAvailabilityService availability;
    private GetAppointmentChangeAvailabilityService changeAvailability;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        create = mock(CreateAppointmentService.class);
        reschedule = mock(RescheduleAppointmentService.class);
        cancel = mock(CancelAppointmentService.class);
        reassign = mock(ReassignAppointmentService.class);
        checkIn = mock(CheckInAppointmentService.class);
        noShow = mock(MarkAppointmentNoShowService.class);
        updateStatus = mock(UpdateAppointmentStatusService.class);
        arrivals = mock(AppointmentArrivalApplicationService.class);
        getAppointments = mock(GetAppointmentsService.class);
        getAdminAppointments = mock(GetAdminAppointmentsService.class);
        availability = mock(GetAppointmentAvailabilityService.class);
        changeAvailability = mock(GetAppointmentChangeAvailabilityService.class);
        var properties = new AppointmentBookingProperties(30, 120, 30, 15, 15, ZoneId.of("Asia/Ho_Chi_Minh"),
                new AppointmentBookingProperties.PublicRateLimit(60, 60), 15, 30000L, false);
        var principal = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.RECEPTIONIST, UUID.randomUUID());
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_RECEPTIONIST"))));
        mvc = MockMvcBuilders.standaloneSetup(
                        new AppointmentBookingController(create, reschedule, cancel, reassign, checkIn, noShow,
                                updateStatus),
                        new AppointmentArrivalController(arrivals, mock(ClinicArrivalProofService.class), properties,
                                Clock.systemUTC()),
                        new AppointmentQueryController(getAppointments, properties,
                                mock(AppointmentInvoicePaidStatusQueryService.class),
                                mock(AppointmentRescheduleCountQueryService.class), Clock.systemUTC()),
                        new AdminAppointmentQueryController(getAdminAppointments, properties,
                                mock(AppointmentInvoicePaidStatusQueryService.class),
                                mock(AppointmentMutationImpactService.class)),
                        new AppointmentAvailabilityController(availability, changeAvailability,
                                mock(DoctorProfileIdentityQueryService.class)))
                .setControllerAdvice(new AppointmentBookingExceptionHandler(), new AppointmentQueryExceptionHandler(),
                        new AppointmentAvailabilityExceptionHandler())
                .setCustomArgumentResolvers(principalResolver(principal))
                .addFilters(new CorrelationIdFilter()).build();
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    /** POST /api/v1/appointments: JSON hỏng, thiếu trường, sai kiểu, UUID/ngày ảo, năm ảo, chuỗi khổng lồ. */
    @ParameterizedTest
    @ValueSource(strings = {
            "{\"serviceId\":",
            "not json",
            "[]",
            "{}",
            "{\"serviceId\":\"not-a-uuid\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"" + START + "\",\"purpose\":\"x\"}",
            "{\"serviceId\":123,\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"" + START + "\",\"purpose\":\"x\"}",
            "{\"serviceId\":\"" + UUID_A + "\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"2026-13-45T10:00:00+07:00\",\"purpose\":\"x\"}",
            "{\"serviceId\":\"" + UUID_A + "\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":12345,\"purpose\":\"x\"}",
            "{\"serviceId\":\"" + UUID_A + "\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"+999999999-12-31T23:59:59-18:00\",\"purpose\":\"x\"}",
            "{\"serviceId\":\"" + UUID_A + "\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"" + START + "\",\"purpose\":\"   \"}",
            "{\"serviceId\":\"" + UUID_A + "\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"" + START + "\",\"purpose\":{\"a\":1}}"
    })
    void createRejectsBadBodies(String body) throws Exception {
        mvc.perform(post(BOOKINGS).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        verifyNoInteractions(create);
    }

    @Test
    void createRejectsHugePurpose() throws Exception {
        String body = "{\"serviceId\":\"" + UUID_A + "\",\"doctorId\":\"" + UUID_B + "\",\"startTime\":\"" + START
                + "\",\"purpose\":\"" + HUGE + "\"}";
        mvc.perform(post(BOOKINGS).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        verifyNoInteractions(create);
    }

    @Test
    void createRejectsNonJsonContentTypeWith415() throws Exception {
        mvc.perform(post(BOOKINGS).contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        verifyNoInteractions(create);
    }

    /** Đổi lịch, đổi bác sĩ, huỷ, đổi trạng thái: id sai kiểu, body xấu, chuỗi khổng lồ. */
    @Test
    void changeEndpointsRejectBadIdsAndBodies() throws Exception {
        String id = UUID.randomUUID().toString();
        mvc.perform(patch(BOOKINGS + "/not-a-uuid/reschedule").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"startTime\":\"" + START + "\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        for (String body : new String[] {"{}", "{\"startTime\":\"2026-13-45T10:00:00+07:00\"}",
                "{\"startTime\":\"+999999999-12-31T23:59:59-18:00\"}", "{\"startTime\":\"" + START + "\",\"doctorId\":7}",
                "{\"startTime\":\"" + START + "\",\"reason\":\"" + HUGE + "\"}"}) {
            mvc.perform(patch(BOOKINGS + "/" + id + "/reschedule").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        }
        for (String body : new String[] {"{\"reason\":\"" + HUGE + "\"}", "{\"reason\":123}", "{\"clinicFault\":\"yes\"}",
                "{\"clinicFault\":1}", "{\"reason\":"}) {
            mvc.perform(post(BOOKINGS + "/" + id + "/cancel").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        }
        for (String body : new String[] {"{}", "{\"doctorId\":\"not-a-uuid\",\"reason\":\"x\"}",
                "{\"doctorId\":\"" + UUID_A + "\",\"reason\":\"" + HUGE + "\"}",
                "{\"doctorId\":\"" + UUID_A + "\"}"}) {
            mvc.perform(post(BOOKINGS + "/" + id + "/reassign").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        }
        for (String body : new String[] {"{}", "{\"targetStatus\":\"" + HUGE + "\"}", "{\"targetStatus\":5}",
                "{\"targetStatus\":\"NO_SHOW\",\"reason\":\"" + HUGE + "\"}"}) {
            mvc.perform(patch(BOOKINGS + "/" + id + "/status").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        }
        verifyNoInteractions(reschedule, cancel, reassign, updateStatus, noShow);
    }

    /** Check-in: thiếu/quá dài Idempotency-Key, UUID xác minh sai. */
    @Test
    void checkInRejectsBadIdempotencyKeyAndBody() throws Exception {
        String url = BOOKINGS + "/" + UUID_A + "/check-in";
        String valid = "{\"verifiedPatientProfileId\":\"" + UUID_B + "\"}";
        mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(valid))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        mvc.perform(post(url).header("Idempotency-Key", " ").contentType(MediaType.APPLICATION_JSON).content(valid))
                .andExpect(status().isBadRequest());
        mvc.perform(post(url).header("Idempotency-Key", "k".repeat(500)).contentType(MediaType.APPLICATION_JSON)
                        .content(valid))
                .andExpect(status().isBadRequest());
        mvc.perform(post(url).header("Idempotency-Key", "key-1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"verifiedPatientProfileId\":\"not-a-uuid\"}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(checkIn);
    }

    /** Ghi nhận đến (QR/thủ công) và danh sách đến: body xấu, chuỗi khổng lồ, tham số sai kiểu. */
    @Test
    void arrivalEndpointsRejectBadInput() throws Exception {
        String qr = BOOKINGS + "/" + UUID_A + "/arrivals";
        for (String body : new String[] {"{}", "{\"proof\":\"" + HUGE + "\"}", "{\"proof\":", "{\"proof\":\" \"}"}) {
            mvc.perform(post(qr).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
            mvc.perform(post(qr + "/manual").contentType(MediaType.APPLICATION_JSON)
                            .content(body.replace("proof", "reason")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        }
        mvc.perform(post(BOOKINGS + "/not-a-uuid/arrivals").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"proof\":\"abc\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        mvc.perform(get("/api/v1/appointment-arrivals").param("date", "2026-13-45"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-31"));
        mvc.perform(get("/api/v1/appointment-arrivals").param("page", "abc")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/appointment-arrivals").param("size", "99999999999")).andExpect(status().isBadRequest());
        verifyNoInteractions(arrivals);
    }

    /** Danh sách lịch hẹn của bệnh nhân/nhân viên và của admin: mọi bộ lọc xấu đều 400 MSG-54. */
    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/appointments", "/api/v1/admin/appointments"})
    void listEndpointsRejectBadFilters(String url) throws Exception {
        String[][] bad = {
                {"page", "-1"}, {"page", "abc"}, {"page", "2147483647"}, {"page", "99999999999999999999"},
                {"page", "1.5"}, {"size", "0"}, {"size", "100000"}, {"size", "-5"}, {"size", "abc"},
                {"from", "2026-13-45"}, {"from", "+999999999-12-31"}, {"to", "-999999999-01-01"}, {"to", "tomorrow"},
                {"status", "BOGUS"}, {"status", HUGE.substring(0, 5000)}, {"doctorId", "not-a-uuid"},
        };
        for (String[] param : bad) {
            mvc.perform(get(url).param(param[0], param[1]))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        mvc.perform(get(url).param("from", "2026-12-31").param("to", "2026-01-01"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        verifyNoInteractions(getAppointments, getAdminAppointments);
    }

    @Test
    void patientOnlyFiltersAndDetailRejectBadValues() throws Exception {
        mvc.perform(get("/api/v1/appointments").param("patientProfileId", "not-a-uuid"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        mvc.perform(get("/api/v1/appointments").param("window", "BOGUS"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        mvc.perform(get("/api/v1/appointments/not-a-uuid"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        verifyNoInteractions(getAppointments);
    }

    /** Khung giờ trống: UUID/ngày ảo, khoảng ngày ngược, id sai kiểu trong path. */
    @Test
    void availabilityEndpointsRejectBadParameters() throws Exception {
        for (String url : new String[] {"/api/v1/appointments/availability", "/api/v1/staff/appointments/availability"}) {
            mvc.perform(get(url).param("serviceId", "not-a-uuid"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
            mvc.perform(get(url).param("serviceId", UUID_A).param("from", "2026-13-45"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
            mvc.perform(get(url).param("serviceId", UUID_A).param("to", HUGE.substring(0, 5000)))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
            mvc.perform(get(url).param("serviceId", UUID_A).param("doctorId", "not-a-uuid"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        for (String suffix : new String[] {"reschedule-availability", "reassignment-availability"}) {
            mvc.perform(get(BOOKINGS + "/not-a-uuid/" + suffix))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
            mvc.perform(get(BOOKINGS + "/" + UUID_A + "/" + suffix).param("from", "2026-13-45"))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("MSG-54"));
        }
        verifyNoInteractions(availability, changeAvailability);
    }

    private static HandlerMethodArgumentResolver principalResolver(AuthenticatedAccount principal) {
        return new HandlerMethodArgumentResolver() {
            @Override
            public boolean supportsParameter(MethodParameter parameter) {
                return AuthenticatedAccount.class.isAssignableFrom(parameter.getParameterType());
            }

            @Override
            public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer mavContainer,
                    NativeWebRequest webRequest, WebDataBinderFactory binderFactory) {
                return principal;
            }
        };
    }
}
