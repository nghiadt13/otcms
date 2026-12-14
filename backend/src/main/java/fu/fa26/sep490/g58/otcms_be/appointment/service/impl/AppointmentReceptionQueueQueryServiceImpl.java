package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentQueryRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentReceptionQueueQueryService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterQueueService;
import java.util.Collection;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Only returns active reception counter queue numbers (1, 2, 3...) issued after the patient
 * actually arrives and scans QR / is queued at the clinic counter. Newly booked appointments
 * no longer receive a pre-assigned priority number at booking time.
 */
@Service
public class AppointmentReceptionQueueQueryServiceImpl implements AppointmentReceptionQueueQueryService {
    private final ReceptionCounterQueueService counterQueue;

    @Autowired
    public AppointmentReceptionQueueQueryServiceImpl(ReceptionCounterQueueService counterQueue) {
        this.counterQueue = counterQueue;
    }

    /** Legacy constructor kept for existing unit tests that instantiate without Spring. */
    public AppointmentReceptionQueueQueryServiceImpl(
            AppointmentQueryRepository appointments,
            AppointmentBookingProperties properties) {
        this.counterQueue = null;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, Integer> receptionQueueNumbers(Collection<AppointmentSlotKey> targets) {
        if (counterQueue == null || targets == null || targets.isEmpty()) {
            return Map.of();
        }
        Set<UUID> targetIds = new HashSet<>();
        for (AppointmentSlotKey item : targets) {
            if (item != null && item.id() != null) {
                targetIds.add(item.id());
            }
        }
        if (targetIds.isEmpty()) {
            return Map.of();
        }
        return counterQueue.findActiveQueueNumbersByAppointmentIds(targetIds);
    }
}
