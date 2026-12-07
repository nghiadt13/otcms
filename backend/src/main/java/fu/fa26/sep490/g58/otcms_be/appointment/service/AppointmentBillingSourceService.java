package fu.fa26.sep490.g58.otcms_be.appointment.service;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Internal feature contract for billing to resolve a registered appointment service. */
public interface AppointmentBillingSourceService {
    BillingSource requireSource(UUID appointmentId);

    default Optional<AppointmentContext> findContext(UUID appointmentId) {
        return Optional.empty();
    }

    record BillingSource(UUID appointmentId, UUID patientProfileId, UUID serviceId, String status,
            String serviceName, BigDecimal servicePrice) { }

    record AppointmentContext(UUID appointmentId, UUID doctorProfileId, Instant startTime, Instant endTime) { }
}
