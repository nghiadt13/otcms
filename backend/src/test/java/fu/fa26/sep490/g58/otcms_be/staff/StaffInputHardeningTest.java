package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentMutationImpactService;
import fu.fa26.sep490.g58.otcms_be.auth.exception.AuthExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.common.web.CorrelationIdFilter;
import fu.fa26.sep490.g58.otcms_be.staff.controller.AdminDoctorProfileController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.DoctorProfileController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.OwnDoctorIntroductionController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffProfileAdminController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffShiftAdminController;
import fu.fa26.sep490.g58.otcms_be.staff.controller.StaffShiftSelfController;
import fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.exception.DoctorProfileExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffInputExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileExceptionHandler;
import fu.fa26.sep490.g58.otcms_be.staff.mapper.DoctorProfileMapper;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.DoctorIntroduction;
import fu.fa26.sep490.g58.otcms_be.staff.repository.DoctorWorkShiftRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffProfileRepository;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.AdminDoctorProfileService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorDirectoryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorProfileIdentityQueryService;
import fu.fa26.sep490.g58.otcms_be.staff.service.DoctorScheduleService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ManageDoctorResourcesService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ProvisionDoctorProfileService;
import fu.fa26.sep490.g58.otcms_be.staff.service.ShiftBatchService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffProfileAdminService;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffShiftAdminService;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.DoctorScheduleServiceImpl;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.ManageDoctorResourcesServiceImpl;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.OwnDoctorIntroductionService;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.StaffShiftAdminServiceImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitMutationImpactService;
import jakarta.validation.ConstraintViolationException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

/**
 * Hostile-input checks for the staff controllers (doctor profiles, shifts, own introduction, staff profiles):
 * broken JSON, wrong types, missing fields, 100 000-character strings, absurd dates and unknown UUIDs must answer
 * 400 VALIDATION_FAILED (or the service's own MSG code) and never reach a service or end in a 5xx.
 */
class StaffInputHardeningTest {
    private static final String BIG = "a".repeat(100_000);
    private static final String BASE_DOCTORS = "/api/v1/admin/doctor-profiles";
    private final AdminDoctorProfileService adminDoctors = mock(AdminDoctorProfileService.class);
    private final ProvisionDoctorProfileService provision = mock(ProvisionDoctorProfileService.class);
    private final ManageDoctorResourcesService resources = mock(ManageDoctorResourcesService.class);
    private final DoctorScheduleService schedules = mock(DoctorScheduleService.class);
    private final OwnDoctorIntroductionService introduction = mock(OwnDoctorIntroductionService.class);
    private final StaffProfileAdminService profiles = mock(StaffProfileAdminService.class);
    private final StaffShiftAdminService shifts = mock(StaffShiftAdminService.class);
    private final UUID id = UUID.randomUUID();
    private MockMvc mvc;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.standaloneSetup(
                        new AdminDoctorProfileController(adminDoctors, mock(DoctorProfileMapper.class)),
                        new DoctorProfileController(mock(DoctorDirectoryService.class), schedules, provision,
                                mock(DoctorProfileMapper.class), resources),
                        new OwnDoctorIntroductionController(introduction),
                        new StaffProfileAdminController(profiles),
                        new StaffShiftAdminController(shifts, mock(ShiftBatchService.class)),
                        new StaffShiftSelfController(shifts))
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .setControllerAdvice(new StaffInputExceptionHandler(), new StaffProfileExceptionHandler(),
                        new DoctorProfileExceptionHandler(), new AuthExceptionHandler())
                .addFilters(new CorrelationIdFilter()).build();
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType("application/json").content(body);
    }

    private void rejected(MockHttpServletRequestBuilder request) throws Exception {
        mvc.perform(request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
    }

    @Test void doctorProfileCreateAndEditRejectHostileBodies() throws Exception {
        String account = "\"accountId\":\"" + id + "\"";
        String[] createBodies = {"{", "[]", "{}", "{" + account + "}",
                "{\"accountId\":\"not-a-uuid\",\"fullName\":\"Nguyen An\"}",
                "{" + account + ",\"fullName\":\"" + BIG + "\"}",
                "{" + account + ",\"fullName\":{\"x\":1}}",
                "{" + account + ",\"fullName\":\"Nguyen An\",\"photoUrl\":\"" + BIG + "\"}",
                "{" + account + ",\"fullName\":\"Nguyen An\",\"workContact\":\"" + BIG + "\"}",
                "{" + account + ",\"fullName\":\"Nguyen An\",\"specialties\":\"" + BIG + "\"}",
                "{" + account + ",\"fullName\":\"Nguyen An\",\"biography\":\"" + BIG + "\"}",
                "{" + account + ",\"fullName\":\"Nguyen An\",\"qualifications\":\"" + BIG + "\"}",
                "{" + account + ",\"fullName\":\"Nguyen An\",\"consultationInformation\":\"" + BIG + "\"}"};
        for (String body : createBodies) rejected(json(post(BASE_DOCTORS), body));
        String[] editBodies = {"{", "{}", "{\"fullName\":\" \"}", "{\"fullName\":\"" + BIG + "\"}",
                "{\"fullName\":\"Nguyen An\",\"biography\":\"" + BIG + "\"}",
                "{\"fullName\":\"Nguyen An\",\"specialties\":[\"x\"]}"};
        for (String body : editBodies) rejected(json(put(BASE_DOCTORS + "/" + id), body));
        rejected(json(put(BASE_DOCTORS + "/not-a-uuid"), "{\"fullName\":\"Nguyen An\"}"));
        verifyNoInteractions(provision, adminDoctors);
    }

    @Test void doctorDirectoryPageAndSearchMapParameterViolationsToBadRequest() throws Exception {
        // The real controller is @Validated: page=-1, size=100000 or a 100 000-character q raise
        // ConstraintViolationException through the AOP proxy.
        when(adminDoctors.search(any(), any(), any()))
                .thenThrow(new ConstraintViolationException("size must be at most 100", Set.of()));
        rejected(get(BASE_DOCTORS + "/page").param("size", "100000"));
        rejected(get(BASE_DOCTORS + "/page").param("page", "abc"));
        rejected(get(BASE_DOCTORS + "/page").param("active", "maybe"));
    }

    @Test void doctorShiftEndpointsRejectHostileInput() throws Exception {
        String shifts = "/api/v1/admin/doctors/" + id + "/shifts";
        for (String body : new String[]{"{", "[]", "{}", "{\"startsAt\":\"not-a-date\",\"endsAt\":\"2030-01-01T00:00:00Z\"}",
                "{\"startsAt\":{\"x\":1},\"endsAt\":\"2030-01-01T00:00:00Z\"}",
                "{\"startsAt\":\"2030-01-01T00:00:00Z\",\"endsAt\":\"2030-01-01T01:00:00Z\",\"roomId\":\"x\"}",
                "{\"startsAt\":\"2030-01-01T00:00:00Z\"}"}) {
            rejected(json(post(shifts), body));
            rejected(json(put(shifts + "/" + UUID.randomUUID()), body));
        }
        rejected(json(post("/api/v1/admin/doctors/not-a-uuid/shifts"),
                "{\"startsAt\":\"2030-01-01T00:00:00Z\",\"endsAt\":\"2030-01-01T01:00:00Z\"}"));
        rejected(delete(shifts + "/not-a-uuid"));
        rejected(get(shifts).param("from", "abc").param("to", "2030-01-01T00:00:00Z"));
        rejected(get(shifts).param("from", "2030-01-01T00:00:00Z"));
        rejected(get("/api/v1/doctors/me/shifts").param("from", "abc").param("to", "2030-01-01T00:00:00Z"));
        rejected(get("/api/v1/doctors/me/shifts"));
        verifyNoInteractions(resources, schedules);
    }

    @Test void doctorDirectoryStateAndImpactRejectIncompleteOrHostileBodies() throws Exception {
        String state = "/api/v1/admin/doctors/" + id + "/directory-state";
        // A missing flag must not silently default to false (that would hide the doctor).
        for (String body : new String[]{"{", "{}", "{\"publiclyVisible\":true}",
                "{\"publiclyVisible\":true,\"acceptingNewBookings\":true}",
                "{\"publiclyVisible\":\"maybe\",\"acceptingNewBookings\":true,\"inActiveDirectory\":true}",
                "{\"publiclyVisible\":true,\"acceptingNewBookings\":null,\"inActiveDirectory\":true}"})
            rejected(json(patch(state), body));
        String impact = "/api/v1/admin/doctors/" + id + "/mutation-impact";
        for (String body : new String[]{"{", "{}",
                "{\"resourceType\":\"" + BIG + "\",\"startsAt\":\"2030-01-01T00:00:00Z\",\"endsAt\":\"2030-01-01T01:00:00Z\"}",
                "{\"resourceType\":\"SHIFT\",\"resourceId\":\"x\",\"startsAt\":\"2030-01-01T00:00:00Z\",\"endsAt\":\"2030-01-01T01:00:00Z\"}",
                "{\"resourceType\":\"SHIFT\",\"startsAt\":\"yesterday\",\"endsAt\":\"2030-01-01T01:00:00Z\"}"})
            rejected(json(post(impact), body));
        verifyNoInteractions(resources);
    }

    @Test void ownIntroductionRejectsHostileBodies() throws Exception {
        for (String body : new String[]{"{", "{}", "{\"specialties\":\"" + BIG + "\",\"qualifications\":\"x\",\"biography\":\"y\"}",
                "{\"specialties\":\"x\",\"qualifications\":\"" + BIG + "\",\"biography\":\"y\"}",
                "{\"specialties\":\"x\",\"qualifications\":\"y\",\"biography\":\"" + BIG + "\"}",
                "{\"specialties\":[\"x\"],\"qualifications\":\"y\",\"biography\":\"z\"}"})
            rejected(json(put("/api/v1/me/doctor-introduction"), body));
        verifyNoInteractions(introduction);
    }

    @Test void staffProfileEndpointsRejectHostileInput() throws Exception {
        String base = "/api/v1/admin/staff-profiles";
        rejected(get(base).param("page", "abc"));
        rejected(get(base).param("size", "99999999999"));
        rejected(get(base).param("public", "maybe"));
        rejected(get(base + "/not-a-uuid"));
        rejected(delete(base + "/not-a-uuid"));
        rejected(get("/api/v1/staff-profiles/not-a-uuid/photo"));
        // Malformed or missing "data" part: client error with the module body, no service call.
        mvc.perform(multipart(base).file(new MockMultipartFile("data", "", "application/json",
                        "{".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart(base).file(new MockMultipartFile("data", "", "application/json",
                        ("{\"accountId\":\"not-a-uuid\",\"displayName\":\"" + BIG + "\"}").getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart(base)).andExpect(status().isBadRequest());
        mvc.perform(multipart(HttpMethod.PUT, base + "/" + id).file(new MockMultipartFile("data", "", "application/json",
                        "[]".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isBadRequest());
        mvc.perform(multipart(HttpMethod.PUT, base + "/" + id + "/photo")).andExpect(status().isBadRequest());
        verifyNoInteractions(profiles);
    }

    @Test void staffShiftEndpointsRejectHostileInput() throws Exception {
        String base = "/api/v1/admin/staff-shifts";
        rejected(get(base).param("from", "2026-13-45").param("to", "2026-12-01"));
        rejected(get(base).param("from", "2026-12-01"));
        rejected(get(base).param("from", "2026-12-01").param("to", "2026-12-02").param("staffId", "x"));
        rejected(get(base).param("from", "2026-12-01").param("to", "2026-12-02").param("roomId", "x"));
        for (String body : new String[]{"{", "[]", "{\"date\":\"2026-02-31\"}", "{\"startTime\":\"25:00\"}",
                "{\"staffId\":\"x\"}", "{\"date\":{\"x\":1}}", "{\"startTime\":\"" + BIG + "\"}"}) {
            rejected(json(post(base), body));
            rejected(json(put(base + "/" + id), body));
        }
        rejected(json(put(base + "/not-a-uuid"), "{}"));
        rejected(delete(base + "/not-a-uuid"));
        rejected(get("/api/v1/me/staff-shifts").param("from", "abc").param("to", "2026-12-02"));
        rejected(get("/api/v1/me/staff-shifts"));
        verifyNoInteractions(shifts);
    }

    @Test void staffShiftListRejectsAbsurdYearsInsteadOfOverflowing() {
        var service = new StaffShiftAdminServiceImpl(mock(StaffShiftAdminRepository.class),
                mock(StaffAccountDirectory.class), mock(ManageVisitRoomService.class), mock(CoordinationGuardService.class));
        for (LocalDate[] range : new LocalDate[][]{{LocalDate.MAX, LocalDate.MAX}, {LocalDate.MIN, LocalDate.MAX},
                {LocalDate.of(1999, 12, 31), LocalDate.of(2000, 1, 1)}, {LocalDate.of(2026, 1, 1), LocalDate.of(2300, 1, 1)}})
            assertEquals("STAFF_SHIFT_REQUEST_INVALID", assertThrows(StaffProfileException.class,
                    () -> service.list(range[0], range[1], null, null, null)).getMessage());
    }

    @Test void nulAndOverLongTextNeverReachTheDatabase() {
        // PostgreSQL cannot store or compare U+0000: it would surface as a 500 instead of a validation error.
        var repository = mock(StaffShiftAdminRepository.class);
        var shiftService = new StaffShiftAdminServiceImpl(repository, mock(StaffAccountDirectory.class),
                mock(ManageVisitRoomService.class), mock(CoordinationGuardService.class));
        LocalDate from = LocalDate.of(2026, 12, 1);
        assertEquals("STAFF_SHIFT_REQUEST_INVALID", assertThrows(StaffProfileException.class,
                () -> shiftService.list(from, from, null, "RECEPTION\u0000IST", null)).getMessage());
        assertEquals("STAFF_SHIFT_REQUEST_INVALID", assertThrows(StaffProfileException.class,
                () -> shiftService.list(from, from, null, BIG, null)).getMessage());
        verifyNoInteractions(repository);

        var guard = mock(CoordinationGuardService.class);
        var intro = new OwnDoctorIntroductionService(mock(StaffProfileRepository.class), guard);
        assertEquals("DOCTOR_PROFILE_INVALID", assertThrows(DoctorProfileException.class, () -> intro.update(id,
                new DoctorIntroduction("Chan thuong chinh hinh", "MD", "Bio\u0000text"))).getMessage());
        assertEquals("DOCTOR_PROFILE_INVALID", assertThrows(DoctorProfileException.class, () -> intro.update(id,
                new DoctorIntroduction("Chan thuong chinh hinh", "M\u0000D", "Bio"))).getMessage());
        verifyNoInteractions(guard);
    }

    @Test void doctorScheduleRangeRejectsInstantsOutsideTheSupportedYears() {
        var service = new DoctorScheduleServiceImpl(mock(StaffProfileRepository.class), mock(DoctorWorkShiftRepository.class));
        Instant far = Instant.parse("3000-01-01T00:00:00Z");
        assertEquals("DOCTOR_SCHEDULE_RANGE_INVALID", assertThrows(DoctorProfileException.class,
                () -> service.forProfile(id, far, far.plus(Duration.ofDays(1)))).getMessage());
        assertEquals("DOCTOR_SCHEDULE_RANGE_INVALID", assertThrows(DoctorProfileException.class,
                () -> service.forProfile(id, Instant.parse("1990-01-01T00:00:00Z"),
                        Instant.parse("1990-01-02T00:00:00Z"))).getMessage());
    }

    @Test void doctorShiftCreateRejectsAbsurdLengthsAndStartDatesBeforeAnyLookup() {
        Instant now = Instant.parse("2026-10-20T09:00:00Z");
        var admin = new AuthenticatedAccount(UUID.randomUUID(), AccountRole.ADMIN, UUID.randomUUID());
        var guard = mock(CoordinationGuardService.class);
        var shiftRepository = mock(DoctorWorkShiftRepository.class);
        var service = new ManageDoctorResourcesServiceImpl(mock(StaffProfileRepository.class), shiftRepository,
                mock(DoctorProfileIdentityQueryService.class), mock(AuditLogWriter.class),
                mock(AppointmentMutationImpactService.class), mock(VisitMutationImpactService.class), guard,
                Clock.fixed(now, ZoneOffset.UTC));
        for (Instant[] interval : new Instant[][]{{now, Instant.MAX}, {now, now.plus(Duration.ofDays(3))},
                {now.plus(Duration.ofDays(500)), now.plus(Duration.ofDays(500)).plusSeconds(3600)}})
            assertEquals("DOCTOR_RESOURCE_REQUEST_INVALID", assertThrows(DoctorProfileException.class,
                    () -> service.createShift(id, interval[0], interval[1], admin, "correlation")).getMessage());
        verifyNoInteractions(guard, shiftRepository);
    }
}
