package fu.fa26.sep490.g58.otcms_be.appointment.service.impl;

import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentQueryRepository;
import fu.fa26.sep490.g58.otcms_be.appointment.repository.AppointmentQueryRepository.ReceptionOrderRow;
import fu.fa26.sep490.g58.otcms_be.appointment.service.AppointmentReceptionQueueQueryService;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class AppointmentReceptionQueueQueryServiceImpl implements AppointmentReceptionQueueQueryService {
    private static final Set<String> EXCLUDED_STATUSES = Set.of(
            "CANCELLED", "AWAITING_PAYMENT", "PAYMENT_EXPIRED");
    private static final Comparator<ReceptionOrderRow> ORDER_COMPARATOR = Comparator
            .comparing(ReceptionOrderRow::getStartTime)
            .thenComparing(ReceptionOrderRow::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(ReceptionOrderRow::getId);

    private final AppointmentQueryRepository appointments;
    private final AppointmentBookingProperties properties;

    public AppointmentReceptionQueueQueryServiceImpl(
            AppointmentQueryRepository appointments,
            AppointmentBookingProperties properties) {
        this.appointments = appointments;
        this.properties = properties;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, Integer> receptionQueueNumbers(Collection<AppointmentSlotKey> targets) {
        if (targets == null || targets.isEmpty()) {
            return Map.of();
        }
        ZoneId zone = properties.clinicTimeZone();
        Set<UUID> targetIds = new HashSet<>();
        LocalDate minDate = null;
        LocalDate maxDate = null;
        for (AppointmentSlotKey item : targets) {
            if (item == null || item.id() == null || item.startTime() == null) continue;
            if (item.status() != null && EXCLUDED_STATUSES.contains(item.status())) continue;
            targetIds.add(item.id());
            LocalDate date = item.startTime().atZone(zone).toLocalDate();
            if (minDate == null || date.isBefore(minDate)) minDate = date;
            if (maxDate == null || date.isAfter(maxDate)) maxDate = date;
        }
        if (targetIds.isEmpty() || minDate == null) {
            return Map.of();
        }

        Instant from = minDate.atStartOfDay(zone).toInstant();
        Instant to = maxDate.plusDays(1).atStartOfDay(zone).toInstant();
        List<ReceptionOrderRow> rows = appointments.findReceptionOrderRows(from, to, EXCLUDED_STATUSES);
        if (rows.isEmpty()) {
            return Map.of();
        }

        Map<LocalDate, List<ReceptionOrderRow>> byDate = new HashMap<>();
        for (ReceptionOrderRow row : rows) {
            LocalDate date = row.getStartTime().atZone(zone).toLocalDate();
            byDate.computeIfAbsent(date, ignored -> new java.util.ArrayList<>()).add(row);
        }

        Map<UUID, Integer> numbers = new HashMap<>();
        for (List<ReceptionOrderRow> dayRows : byDate.values()) {
            dayRows.sort(ORDER_COMPARATOR);
            for (int i = 0; i < dayRows.size(); i++) {
                UUID id = dayRows.get(i).getId();
                if (targetIds.contains(id)) {
                    numbers.put(id, i + 1);
                }
            }
        }
        return Map.copyOf(numbers);
    }
}
