package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterQueueListResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterTicketItem;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.PublicTicketResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.TicketKind;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInReceptionQueueEntryJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterQueueService;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReceptionCounterQueueServiceImpl implements ReceptionCounterQueueService {
    private static final long RECEPTION_QUEUE_LOCK_NAMESPACE = 84_719_200L;
    private static final Set<String> VALID_EXIT_REASONS = Set.of(
            "CARE_STARTED", "CANCELLED", "VISIT_CLOSED", "NO_SHOW_EXPIRED");
    private static final SecureRandom RANDOM = new SecureRandom();

    private final WalkInReceptionQueueEntryJpaRepository entries;
    private final AppointmentBookingProperties booking;
    private final Clock clock;

    public ReceptionCounterQueueServiceImpl(
            WalkInReceptionQueueEntryJpaRepository entries,
            AppointmentBookingProperties booking,
            Clock clock) {
        this.entries = entries;
        this.booking = booking;
        this.clock = clock;
    }

    @Override
    @Transactional
    public PublicTicketResponse issueWalkInTicket(String displayName, String phone, String serviceType) {
        String cleanName = requireDisplayName(displayName);
        String cleanPhone = requirePhone(phone);
        Instant now = clock.instant();
        LocalDate today = clinicDate(now);
        String cleanServiceType = cleanText(serviceType, 32);
        int nextNumber = nextDailyNumber(today);
        String token = generateTicketToken();
        QueueEntryJpaEntity saved = entries.saveAndFlush(
                QueueEntryJpaEntity.receptionWalkInTicket(
                        today, nextNumber, cleanName, cleanPhone, cleanServiceType, token, now));
        long ahead = entries.countWaitingAhead(today, nextNumber);
        return toPublic(saved, ahead);
    }

    @Override
    @Transactional
    public CounterTicketItem issueWalkInManual(String displayName, String phone, String serviceType,
            AuthenticatedAccount actor) {
        requireReceptionist(actor);
        String cleanName = requireDisplayName(displayName);
        String cleanPhone = requirePhone(phone);
        Instant now = clock.instant();
        LocalDate today = clinicDate(now);
        String cleanServiceType = cleanText(serviceType, 32);
        int nextNumber = nextDailyNumber(today);
        String token = generateTicketToken();
        QueueEntryJpaEntity saved = entries.saveAndFlush(
                QueueEntryJpaEntity.receptionWalkInTicket(
                        today, nextNumber, cleanName, cleanPhone, cleanServiceType, token, now));
        return toItem(saved);
    }

    @Override
    @Transactional
    public CounterTicketItem ensureQueuedForAppointment(UUID appointmentId, String displayName, Instant arrivedAt) {
        if (appointmentId == null) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        Optional<QueueEntryJpaEntity> existing = entries.findActiveByAppointmentId(appointmentId);
        if (existing.isPresent()) {
            return toItem(existing.get());
        }
        Instant effectiveTime = arrivedAt != null ? arrivedAt : clock.instant();
        LocalDate today = clinicDate(effectiveTime);
        int nextNumber = nextDailyNumber(today);
        QueueEntryJpaEntity saved = entries.saveAndFlush(
                QueueEntryJpaEntity.receptionAppointmentTicket(
                        appointmentId, today, nextNumber, cleanText(displayName, 120), effectiveTime));
        return toItem(saved);
    }

    @Override
    @Transactional
    public CounterTicketItem ensureQueuedForCashClinicalOrder(UUID visitId, UUID serviceOrderRoundId, Instant queuedAt) {
        if (visitId == null || serviceOrderRoundId == null) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        Optional<QueueEntryJpaEntity> existing = entries.findActiveByServiceOrderRoundId(serviceOrderRoundId);
        if (existing.isPresent()) {
            return toItem(existing.get());
        }
        Instant effectiveTime = queuedAt != null ? queuedAt : clock.instant();
        LocalDate today = clinicDate(effectiveTime);
        int nextNumber = nextDailyNumber(today);
        QueueEntryJpaEntity saved = entries.saveAndFlush(
                QueueEntryJpaEntity.receptionCashOrderTicket(
                        visitId, serviceOrderRoundId, today, nextNumber, effectiveTime));
        return toItem(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public PublicTicketResponse getPublicTicketStatus(String ticketToken) {
        if (ticketToken == null || ticketToken.isBlank() || ticketToken.length() > 64) {
            throw new VisitOperationException("RESOURCE_NOT_FOUND");
        }
        QueueEntryJpaEntity entry = entries.findByTicketToken(ticketToken.trim())
                .orElseThrow(() -> new VisitOperationException("RESOURCE_NOT_FOUND"));
        LocalDate day = entry.getClinicDate() != null ? entry.getClinicDate() : clinicDate(clock.instant());
        int number = entry.getQueueNumber() != null ? entry.getQueueNumber() : 0;
        long ahead = "WAITING".equals(entry.getStatus()) ? entries.countWaitingAhead(day, number) : 0L;
        return toPublic(entry, ahead);
    }

    @Override
    @Transactional(readOnly = true)
    public CounterQueueListResponse listToday(AuthenticatedAccount actor) {
        requireReceptionist(actor);
        LocalDate today = clinicDate(clock.instant());
        List<CounterTicketItem> items = entries.findTodayReceptionTickets(today).stream()
                .map(ReceptionCounterQueueServiceImpl::toItem)
                .toList();
        return new CounterQueueListResponse(today, items);
    }

    @Override
    @Transactional
    public Optional<CounterTicketItem> callNext(AuthenticatedAccount actor) {
        requireReceptionist(actor);
        Instant now = clock.instant();
        LocalDate today = clinicDate(now);
        entries.lockDailySequence(lockKeyFor(today));
        Optional<QueueEntryJpaEntity> next = entries.findActiveReceptionTickets(today).stream()
                .filter(entry -> "WAITING".equals(entry.getStatus()))
                .findFirst();
        if (next.isEmpty()) {
            return Optional.empty();
        }
        QueueEntryJpaEntity entry = next.get();
        entry.call(now);
        return Optional.of(toItem(entries.saveAndFlush(entry)));
    }

    @Override
    @Transactional
    public CounterTicketItem callSpecific(UUID entryId, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        QueueEntryJpaEntity entry = lockReceptionEntry(entryId);
        if ("LEFT_RECEPTION".equals(entry.getStatus())) {
            throw new VisitOperationException("INVALID_STATE");
        }
        entry.call(clock.instant());
        return toItem(entries.saveAndFlush(entry));
    }

    @Override
    @Transactional
    public CounterTicketItem markAbsent(UUID entryId, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        QueueEntryJpaEntity entry = lockReceptionEntry(entryId);
        if ("LEFT_RECEPTION".equals(entry.getStatus())) {
            throw new VisitOperationException("INVALID_STATE");
        }
        entry.markAbsent(clock.instant());
        return toItem(entries.saveAndFlush(entry));
    }

    @Override
    @Transactional
    public CounterTicketItem recall(UUID entryId, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        QueueEntryJpaEntity entry = lockReceptionEntry(entryId);
        if ("LEFT_RECEPTION".equals(entry.getStatus())) {
            throw new VisitOperationException("INVALID_STATE");
        }
        entry.recallToReception();
        return toItem(entries.saveAndFlush(entry));
    }

    @Override
    @Transactional
    public CounterTicketItem complete(UUID entryId, UUID visitId, String reason, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        QueueEntryJpaEntity entry = lockReceptionEntry(entryId);
        if ("LEFT_RECEPTION".equals(entry.getStatus())) {
            return toItem(entry);
        }
        String exitReason = (reason == null || reason.isBlank()) ? "CARE_STARTED" : reason.trim();
        if (!VALID_EXIT_REASONS.contains(exitReason)) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        if (visitId != null) {
            entry.attachVisit(visitId);
        }
        entry.closeReception(clock.instant(), exitReason);
        return toItem(entries.saveAndFlush(entry));
    }

    private QueueEntryJpaEntity lockReceptionEntry(UUID entryId) {
        if (entryId == null) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return entries.findReceptionByIdForUpdate(entryId)
                .orElseThrow(() -> new VisitOperationException("RESOURCE_NOT_FOUND"));
    }

    private int nextDailyNumber(LocalDate clinicDate) {
        entries.lockDailySequence(lockKeyFor(clinicDate));
        return entries.findMaxQueueNumber(clinicDate) + 1;
    }

    private LocalDate clinicDate(Instant instant) {
        return instant.atZone(booking.clinicTimeZone()).toLocalDate();
    }

    private static long lockKeyFor(LocalDate date) {
        return RECEPTION_QUEUE_LOCK_NAMESPACE + date.toEpochDay();
    }

    private static String requireDisplayName(String value) {
        String clean = cleanText(value, 120);
        if (clean == null) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return clean;
    }

    private static String requirePhone(String value) {
        String clean = cleanText(value, 20);
        if (clean == null) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        return clean;
    }

    private static String cleanText(String value, int maxLength) {
        if (value == null) return null;
        String trimmed = value.trim();
        if (trimmed.isEmpty()) return null;
        return trimmed.length() > maxLength ? trimmed.substring(0, maxLength) : trimmed;
    }

    private static String generateTicketToken() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static void requireReceptionist(AuthenticatedAccount actor) {
        if (actor == null || actor.accountRole() != AccountRole.RECEPTIONIST) {
            throw new VisitOperationException("MSG-40");
        }
    }

    private static TicketKind resolveKind(QueueEntryJpaEntity entity) {
        if (entity.getServiceOrderRoundId() != null) {
            return TicketKind.CASH_CLINICAL_ORDER;
        }
        if (entity.getAppointmentId() != null) {
            return TicketKind.UNPAID_APPOINTMENT;
        }
        return TicketKind.WALK_IN;
    }

    private static PublicTicketResponse toPublic(QueueEntryJpaEntity entity, long ahead) {
        return new PublicTicketResponse(
                entity.getId(),
                entity.getClinicDate(),
                entity.getQueueNumber() != null ? entity.getQueueNumber() : 0,
                entity.getCounterDisplayName(),
                entity.getCounterPhone(),
                entity.getCounterServiceType(),
                entity.getStatus(),
                entity.getTicketToken(),
                ahead,
                entity.getArrivedAt(),
                entity.getCalledAt());
    }

    private static CounterTicketItem toItem(QueueEntryJpaEntity entity) {
        return new CounterTicketItem(
                entity.getId(),
                entity.getClinicDate(),
                entity.getQueueNumber() != null ? entity.getQueueNumber() : 0,
                resolveKind(entity),
                entity.getStatus(),
                entity.getCounterDisplayName(),
                entity.getCounterPhone(),
                entity.getCounterServiceType(),
                entity.getVisitId(),
                entity.getAppointmentId(),
                entity.getServiceOrderRoundId(),
                entity.getArrivedAt(),
                entity.getCalledAt(),
                entity.getAbsentAt(),
                entity.getLeftAt(),
                entity.getExitReason());
    }
}
