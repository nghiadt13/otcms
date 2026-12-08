package fu.fa26.sep490.g58.otcms_be.appointment.service;

import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Computes dynamic clinic-wide daily reception queue numbers for appointments. */
public interface AppointmentReceptionQueueQueryService {
    record AppointmentSlotKey(UUID id, Instant startTime, String status) {}

    Map<UUID, Integer> receptionQueueNumbers(Collection<AppointmentSlotKey> appointments);
}
