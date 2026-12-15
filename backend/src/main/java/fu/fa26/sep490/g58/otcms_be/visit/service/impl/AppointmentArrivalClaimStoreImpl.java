package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.repository.AppointmentArrivalRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.AppointmentArrivalClaimStore;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AppointmentArrivalClaimStoreImpl implements AppointmentArrivalClaimStore {
    private final AppointmentArrivalRepository arrivals;

    public AppointmentArrivalClaimStoreImpl(AppointmentArrivalRepository arrivals) {
        this.arrivals = arrivals;
    }

    @Override
    @Transactional
    public ArrivalClaim record(UUID appointmentId, UUID patientProfileId, UUID actorAccountId,
            String source, String reason, Instant arrivedAt) {
        arrivals.claimIfUnrecorded(appointmentId, patientProfileId, actorAccountId, source, reason,
                Timestamp.from(arrivedAt));
        ArrivalClaim row = find(appointmentId)
                .orElseThrow(() -> new VisitOperationException("ARRIVAL_RECORD_UNAVAILABLE"));
        if (!patientProfileId.equals(row.patientProfileId())) {
            throw new VisitOperationException("ARRIVAL_RECORD_CONFLICT");
        }
        return row;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ArrivalClaim> find(UUID appointmentId) {
        return arrivals.findArrival(appointmentId).stream().findFirst().map(AppointmentArrivalClaimStoreImpl::toClaim);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ArrivalClaim> list(Instant fromInclusive, Instant toExclusive, Instant cursorArrivedAt,
            UUID cursorAppointmentId, int limit) {
        return arrivals.findArrivals(Timestamp.from(fromInclusive), Timestamp.from(toExclusive),
                        cursorArrivedAt == null ? null : Timestamp.from(cursorArrivedAt), cursorAppointmentId, limit)
                .stream()
                .map(AppointmentArrivalClaimStoreImpl::toClaim)
                .toList();
    }

    private static ArrivalClaim toClaim(Object[] row) {
        return new ArrivalClaim((UUID) row[0], (UUID) row[1], (UUID) row[2], (String) row[3],
                (String) row[4], instant(row[5]), instant(row[6]));
    }

    private static Instant instant(Object value) {
        if (value instanceof Instant instant) return instant;
        if (value instanceof Timestamp timestamp) return timestamp.toInstant();
        if (value instanceof java.time.OffsetDateTime dateTime) return dateTime.toInstant();
        throw new IllegalStateException("Unexpected arrival timestamp type");
    }
}
