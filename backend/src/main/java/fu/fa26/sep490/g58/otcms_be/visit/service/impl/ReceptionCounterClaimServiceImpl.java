package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.staff.service.StaffRoomAssignmentQueryService;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.VisitRoom;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ActiveClaim;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.ClaimResult;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterClaimDtos.CounterClaimsStateResponse;
import fu.fa26.sep490.g58.otcms_be.visit.service.ManageVisitRoomService;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterClaimService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

/**
 * In-memory atomic lease/claim registry for receptionists (zero new DB tables).
 * Keyed by authenticated receptionist accountId so concurrent calls from multiple counters never collide.
 */
@Service
public class ReceptionCounterClaimServiceImpl implements ReceptionCounterClaimService {
    static final Duration CLAIM_TTL = Duration.ofMinutes(5);
    private static final String DEFAULT_HOLDER_LABEL = "quầy khác";

    private final ManageVisitRoomService rooms;
    private final StaffRoomAssignmentQueryService roomAssignments;
    private final AppointmentBookingProperties booking;
    private final Clock clock;

    private final ConcurrentHashMap<UUID, ActiveClaim> claimsByAppointment = new ConcurrentHashMap<>();
    private final Object claimLock = new Object();

    public ReceptionCounterClaimServiceImpl(
            ManageVisitRoomService rooms,
            StaffRoomAssignmentQueryService roomAssignments,
            AppointmentBookingProperties booking,
            Clock clock) {
        this.rooms = rooms;
        this.roomAssignments = roomAssignments;
        this.booking = booking;
        this.clock = clock;
    }

    @Override
    public CounterClaimsStateResponse getState(AuthenticatedAccount actor) {
        requireReceptionist(actor);
        Instant now = clock.instant();
        String assignedLabel = findTodayAssignedCounterLabel(actor.accountId(), now);
        List<ActiveClaim> activeClaims;
        synchronized (claimLock) {
            evictExpired(now);
            activeClaims = List.copyOf(claimsByAppointment.values());
        }
        return new CounterClaimsStateResponse(actor.accountId(), assignedLabel, activeClaims);
    }

    @Override
    public Optional<ActiveClaim> claimNext(AuthenticatedAccount actor, List<UUID> candidateAppointmentIds) {
        requireReceptionist(actor);
        if (candidateAppointmentIds == null || candidateAppointmentIds.isEmpty()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        String holderLabel = Optional.ofNullable(findTodayAssignedCounterLabel(actor.accountId(), now))
                .orElse(DEFAULT_HOLDER_LABEL);
        synchronized (claimLock) {
            evictExpired(now);
            for (UUID candidateId : candidateAppointmentIds) {
                if (candidateId == null) continue;
                ActiveClaim existing = claimsByAppointment.get(candidateId);
                if (existing == null || existing.claimedByAccountId().equals(actor.accountId())) {
                    releaseOtherClaimsByAccount(actor.accountId(), candidateId);
                    ActiveClaim granted = new ActiveClaim(
                            candidateId,
                            actor.accountId(),
                            holderLabel,
                            now.plus(CLAIM_TTL));
                    claimsByAppointment.put(candidateId, granted);
                    return Optional.of(granted);
                }
            }
            return Optional.empty();
        }
    }

    @Override
    public ClaimResult claimSpecific(AuthenticatedAccount actor, UUID appointmentId) {
        requireReceptionist(actor);
        if (appointmentId == null) {
            throw new VisitOperationException("MSG-50");
        }
        Instant now = clock.instant();
        String holderLabel = Optional.ofNullable(findTodayAssignedCounterLabel(actor.accountId(), now))
                .orElse(DEFAULT_HOLDER_LABEL);
        synchronized (claimLock) {
            evictExpired(now);
            ActiveClaim existing = claimsByAppointment.get(appointmentId);
            if (existing != null && !existing.claimedByAccountId().equals(actor.accountId())) {
                return new ClaimResult(
                        false,
                        existing,
                        "Hồ sơ đang được xử lý tại " + existing.holderLabel() + ".");
            }
            releaseOtherClaimsByAccount(actor.accountId(), appointmentId);
            ActiveClaim granted = new ActiveClaim(
                    appointmentId,
                    actor.accountId(),
                    holderLabel,
                    now.plus(CLAIM_TTL));
            claimsByAppointment.put(appointmentId, granted);
            return new ClaimResult(true, granted, null);
        }
    }

    @Override
    public void release(AuthenticatedAccount actor, UUID appointmentId) {
        requireReceptionist(actor);
        if (appointmentId == null) return;
        synchronized (claimLock) {
            evictExpired(clock.instant());
            claimsByAppointment.remove(appointmentId);
        }
    }

    private void evictExpired(Instant now) {
        claimsByAppointment.entrySet().removeIf(entry -> !entry.getValue().expiresAt().isAfter(now));
    }

    private void releaseOtherClaimsByAccount(UUID accountId, UUID keepAppointmentId) {
        claimsByAppointment.entrySet().removeIf(entry ->
                entry.getValue().claimedByAccountId().equals(accountId)
                        && !entry.getKey().equals(keepAppointmentId));
    }

    private String findTodayAssignedCounterLabel(UUID accountId, Instant now) {
        List<VisitRoom> receptionRooms = rooms.listAll().stream()
                .filter(VisitRoom::active)
                .filter(room -> "RECEPTION".equals(room.type()))
                .sorted(Comparator.comparing(VisitRoom::roomCode, Comparator.nullsLast(String::compareToIgnoreCase))
                        .thenComparing(VisitRoom::id))
                .toList();
        if (receptionRooms.isEmpty()) return null;
        var zone = booking.clinicTimeZone();
        var today = now.atZone(zone).toLocalDate();
        Instant dayStart = today.atStartOfDay(zone).toInstant();
        Instant dayEnd = today.plusDays(1).atStartOfDay(zone).toInstant();
        Set<UUID> assignedRoomIds = roomAssignments.assignedRoomIdsInWindow(accountId, dayStart, dayEnd);
        return receptionRooms.stream()
                .filter(room -> assignedRoomIds.contains(room.id()))
                .map(room -> room.displayLabel() != null && !room.displayLabel().isBlank()
                        ? room.displayLabel()
                        : room.roomCode())
                .findFirst()
                .orElse(null);
    }

    private static void requireReceptionist(AuthenticatedAccount actor) {
        if (actor == null || actor.accountId() == null || actor.accountRole() == null) {
            throw new VisitOperationException("MSG-40");
        }
    }
}
