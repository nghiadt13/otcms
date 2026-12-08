package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentQueryRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentQueryRepository.ReceptionOrderRow;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentReceptionQueueQueryService.AppointmentSlotKey;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

class AppointmentReceptionQueueQueryServiceImplTest {

    @Test
    void assignsDailyReceptionQueueNumbersByStartTimeThenCreatedAt() {
        AppointmentQueryRepository repository = Mockito.mock(AppointmentQueryRepository.class);
        AppointmentBookingProperties properties = Mockito.mock(AppointmentBookingProperties.class);
        when(properties.clinicTimeZone()).thenReturn(ZoneId.of("Asia/Ho_Chi_Minh"));
        var service = new AppointmentReceptionQueueQueryServiceImpl(repository, properties);

        UUID idEarliest = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID idSameSlotFirst = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID idSameSlotSecond = UUID.fromString("00000000-0000-0000-0000-000000000003");
        UUID idCancelled = UUID.fromString("00000000-0000-0000-0000-000000000004");
        UUID idNextDay = UUID.fromString("00000000-0000-0000-0000-000000000005");

        Instant day1Slot1 = Instant.parse("2026-12-08T10:15:00Z");
        Instant day1Slot2 = Instant.parse("2026-12-08T12:45:00Z");
        Instant day2Slot1 = Instant.parse("2026-12-09T01:00:00Z");

        when(repository.findReceptionOrderRows(any(), any(), any())).thenReturn(List.of(
                row(idSameSlotSecond, day1Slot2, Instant.parse("2026-12-07T09:00:00Z")),
                row(idEarliest, day1Slot1, Instant.parse("2026-12-07T10:00:00Z")),
                row(idSameSlotFirst, day1Slot2, Instant.parse("2026-12-07T08:00:00Z")),
                row(idNextDay, day2Slot1, Instant.parse("2026-12-07T11:00:00Z"))
        ));

        Map<UUID, Integer> numbers = service.receptionQueueNumbers(List.of(
                new AppointmentSlotKey(idSameSlotSecond, day1Slot2, "CONFIRMED"),
                new AppointmentSlotKey(idEarliest, day1Slot1, "CHECKED_IN"),
                new AppointmentSlotKey(idSameSlotFirst, day1Slot2, "CONFIRMED"),
                new AppointmentSlotKey(idCancelled, day1Slot1, "CANCELLED"),
                new AppointmentSlotKey(idNextDay, day2Slot1, "CONFIRMED")
        ));

        assertEquals(1, numbers.get(idEarliest));
        assertEquals(2, numbers.get(idSameSlotFirst));
        assertEquals(3, numbers.get(idSameSlotSecond));
        assertNull(numbers.get(idCancelled));
        assertEquals(1, numbers.get(idNextDay));
    }

    private static ReceptionOrderRow row(UUID id, Instant startTime, Instant createdAt) {
        return new ReceptionOrderRow() {
            @Override public UUID getId() { return id; }
            @Override public Instant getStartTime() { return startTime; }
            @Override public Instant getCreatedAt() { return createdAt; }
        };
    }
}
