package fu.fa26.sep490.g58.otcms_be.billing.service;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Read-only payment status lookup for appointment projections. */
public interface AppointmentInvoicePaidStatusQueryService {
    Map<UUID, Boolean> paidStatus(Collection<UUID> appointmentIds);

    default Map<UUID, String> feeStatuses(Collection<UUID> appointmentIds) {
        return paidStatus(appointmentIds).entrySet().stream()
                .collect(java.util.stream.Collectors.toUnmodifiableMap(
                        Map.Entry::getKey,
                        entry -> Boolean.TRUE.equals(entry.getValue()) ? "PAID" : "UNPAID"));
    }
}
