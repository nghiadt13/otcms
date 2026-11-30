package fu.fa26.sep490.g58.otcms_be.staff;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import fu.fa26.sep490.g58.otcms_be.auth.service.StaffAccountDirectory;
import fu.fa26.sep490.g58.otcms_be.common.service.CoordinationGuardService;
import fu.fa26.sep490.g58.otcms_be.staff.exception.StaffProfileException;
import fu.fa26.sep490.g58.otcms_be.staff.model.dto.request.StaffShiftRequest;
import fu.fa26.sep490.g58.otcms_be.staff.repository.StaffShiftAdminRepository;
import fu.fa26.sep490.g58.otcms_be.staff.service.impl.StaffShiftAdminServiceImpl;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/** Shift time rules are checked before any lookup: 15-minute steps, 30 minutes to 12 hours, at most 365 days ahead. */
class StaffShiftAdminInputRulesTest {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final StaffShiftAdminRepository shifts = mock(StaffShiftAdminRepository.class);
    private final StaffAccountDirectory accounts = mock(StaffAccountDirectory.class);
    private final ManageVisitRoomService rooms = mock(ManageVisitRoomService.class);
    private final CoordinationGuardService guard = mock(CoordinationGuardService.class);
    private final StaffShiftAdminServiceImpl service = new StaffShiftAdminServiceImpl(shifts, accounts, rooms, guard);

    static Stream<Arguments> invalidTimes() {
        LocalDate tomorrow = LocalDate.now(ZONE).plusDays(1);
        LocalDate tooFar = LocalDate.now(ZONE).plusDays(366);
        return Stream.of(
                Arguments.of(tomorrow, LocalTime.of(8, 7), LocalTime.of(8, 22)),
                Arguments.of(tomorrow, LocalTime.of(8, 0), LocalTime.of(8, 10)),
                Arguments.of(tomorrow, LocalTime.of(8, 0), LocalTime.of(8, 15)),
                Arguments.of(tomorrow, LocalTime.of(7, 0), LocalTime.of(19, 15)),
                Arguments.of(tomorrow, LocalTime.of(8, 0, 30), LocalTime.of(12, 0)),
                Arguments.of(tooFar, LocalTime.of(8, 0), LocalTime.of(12, 0)));
    }

    @ParameterizedTest
    @MethodSource("invalidTimes")
    void rejectsShiftsOffTheQuarterHourTooShortTooLongOrTooFarAhead(LocalDate date, LocalTime start, LocalTime end) {
        var request = new StaffShiftRequest(UUID.randomUUID(), UUID.randomUUID(), date, start, end);
        assertEquals("STAFF_SHIFT_REQUEST_INVALID",
                assertThrows(StaffProfileException.class, () -> service.create(request)).getMessage());
        verifyNoInteractions(shifts, accounts, rooms, guard);
    }
}
