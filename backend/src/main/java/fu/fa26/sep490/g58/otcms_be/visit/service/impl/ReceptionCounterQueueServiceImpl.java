package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.config.AppointmentBookingProperties;
import fu.fa26.sep490.g58.otcms_be.visit.exception.VisitOperationException;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterQueueListResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.CounterTicketItem;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.DispatchAction;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.DispatchTargetResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.PublicTicketResponse;
import fu.fa26.sep490.g58.otcms_be.visit.model.dto.ReceptionCounterQueueDtos.TicketKind;
import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInReceptionQueueEntryJpaRepository;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInReceptionQueueEntryJpaRepository.CashClinicalVisitMatch;
import fu.fa26.sep490.g58.otcms_be.visit.repository.WalkInReceptionQueueEntryJpaRepository.UnpaidAppointmentMatch;
import fu.fa26.sep490.g58.otcms_be.visit.service.ReceptionCounterQueueService;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Base64;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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
        Optional<QueueEntryJpaEntity> existingByRound = entries.findActiveByServiceOrderRoundId(serviceOrderRoundId);
        if (existingByRound.isPresent()) {
            return toItem(existingByRound.get());
        }
        Optional<QueueEntryJpaEntity> existingByVisit = entries.findActiveReceptionByVisitId(visitId);
        if (existingByVisit.isPresent()) {
            return toItem(existingByVisit.get());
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
    public Map<UUID, Integer> findActiveQueueNumbersByAppointmentIds(Collection<UUID> appointmentIds) {
        if (appointmentIds == null || appointmentIds.isEmpty()) {
            return Map.of();
        }
        Map<UUID, Integer> numbers = new HashMap<>();
        for (QueueEntryJpaEntity entry : entries.findActiveByAppointmentIds(appointmentIds)) {
            if (entry.getAppointmentId() != null && entry.getQueueNumber() != null) {
                numbers.put(entry.getAppointmentId(), entry.getQueueNumber());
            }
        }
        return Map.copyOf(numbers);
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
        return listToday(null, PageRequest.of(0, 100, Sort.by("queue_number").ascending()), actor);
    }

    @Override
    @Transactional(readOnly = true)
    public CounterQueueListResponse listToday(String search, Pageable pageable, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        LocalDate today = clinicDate(clock.instant());
        String cleanSearch = search == null ? "" : search.trim().toLowerCase(java.util.Locale.ROOT);
        Pageable effective = pageable != null
                ? pageable
                : PageRequest.of(0, 5, Sort.by("queue_number").ascending());
        Page<QueueEntryJpaEntity> pageResult = entries.findActiveReceptionTicketsPage(today, cleanSearch, effective);
        List<CounterTicketItem> items = pageResult.getContent().stream()
                .map(ReceptionCounterQueueServiceImpl::toItem)
                .toList();
        return new CounterQueueListResponse(
                today,
                items,
                pageResult.getNumber(),
                pageResult.getSize(),
                pageResult.getTotalElements(),
                pageResult.getTotalPages());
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

    @Override
    @Transactional(readOnly = true)
    public DispatchTargetResponse resolveDispatchTarget(UUID entryId, AuthenticatedAccount actor) {
        requireReceptionist(actor);
        if (entryId == null) {
            throw new VisitOperationException("VALIDATION_FAILED");
        }
        QueueEntryJpaEntity entry = entries.findById(entryId)
                .filter(e -> QueueEntryJpaEntity.STAGE_RECEPTION.equals(e.getStage()))
                .orElseThrow(() -> new VisitOperationException("RESOURCE_NOT_FOUND"));
        String searchHint = entry.getCounterPhone() != null && !entry.getCounterPhone().isBlank()
                ? entry.getCounterPhone().trim()
                : (entry.getCounterDisplayName() != null ? entry.getCounterDisplayName().trim() : "");
        String phoneSuffix = phoneSuffix9(entry.getCounterPhone());
        String fullName = entry.getCounterDisplayName() == null
                ? ""
                : entry.getCounterDisplayName().trim().toLowerCase(java.util.Locale.ROOT);

        if (entry.getServiceOrderRoundId() != null && entry.getVisitId() != null) {
            return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_CASH_PAYMENT,
                    null, null, entry.getCounterDisplayName(), null, entry.getVisitId(), searchHint, null);
        }
        if (entry.getAppointmentId() != null) {
            return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_APPOINTMENT,
                    null, null, entry.getCounterDisplayName(), entry.getAppointmentId(), null, searchHint, null);
        }

        if ("CLINICAL_ORDER_PAYMENT".equals(entry.getCounterServiceType())) {
            List<CashClinicalVisitMatch> matches = (phoneSuffix.isEmpty() && fullName.isEmpty())
                    ? List.of()
                    : entries.findOpenCashVisitsByPhoneOrName(phoneSuffix, fullName);
            CashClinicalVisitMatch picked = pickBestCashVisit(matches, phoneSuffix, fullName);
            if (picked != null) {
                return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_CASH_PAYMENT,
                        picked.getPatientProfileId(), null, picked.getFullName(), null,
                        picked.getVisitId(), searchHint, null);
            }
            return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_PATIENT_SEARCH,
                    null, null, entry.getCounterDisplayName(), null, null, searchHint,
                    "Khách chọn Thanh toán chỉ định nhưng chưa thấy khoản chỉ định tiền mặt đang chờ — vui lòng kiểm tra hồ sơ bên dưới.");
        }

        if ("APPOINTMENT_PAYMENT".equals(entry.getCounterServiceType())) {
            LocalDate today = clinicDate(clock.instant());
            Instant from = today.atStartOfDay(booking.clinicTimeZone()).toInstant();
            Instant to = today.plusDays(1).atStartOfDay(booking.clinicTimeZone()).toInstant();
            List<UnpaidAppointmentMatch> matches = (phoneSuffix.isEmpty() && fullName.isEmpty())
                    ? List.of()
                    : entries.findTodayUnpaidAppointmentsByPhoneOrName(from, to, phoneSuffix, fullName);
            UnpaidAppointmentMatch picked = pickSingleAppointment(matches, phoneSuffix, fullName);
            if (picked != null) {
                return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_APPOINTMENT,
                        picked.getPatientProfileId(), picked.getPatientCode(), picked.getFullName(),
                        picked.getAppointmentId(), null, searchHint, null);
            }
            return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_PATIENT_SEARCH,
                    null, null, entry.getCounterDisplayName(), null, null, searchHint,
                    "Khách chọn Thanh toán lịch hẹn — vui lòng chọn hồ sơ từ kết quả tìm kiếm bên dưới để xác minh & thu phí.");
        }

        String displayName = entry.getCounterDisplayName() != null ? entry.getCounterDisplayName() : "Chưa rõ tên";
        String phonePart = entry.getCounterPhone() != null ? " · SĐT: " + entry.getCounterPhone() : "";
        return new DispatchTargetResponse(entry.getId(), DispatchAction.OPEN_PATIENT_SEARCH,
                null, null, entry.getCounterDisplayName(), null, null, searchHint,
                "Khách vãng lai đặt lịch khám: " + displayName + phonePart + " — chọn hoặc tạo hồ sơ để đặt lịch.");
    }

    private static String phoneSuffix9(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("\\D", "");
        if (digits.isEmpty()) return "";
        return digits.length() > 9 ? digits.substring(digits.length() - 9) : digits;
    }

    private static CashClinicalVisitMatch pickBestCashVisit(
            List<CashClinicalVisitMatch> matches, String phoneSuffix, String fullName) {
        if (matches.isEmpty()) return null;
        for (CashClinicalVisitMatch m : matches) {
            boolean phoneOk = phoneSuffix.isEmpty() || phoneSuffix9(m.getPhoneCanonical()).equals(phoneSuffix);
            boolean nameOk = fullName.isEmpty() || (m.getFullName() != null
                    && m.getFullName().trim().toLowerCase(java.util.Locale.ROOT).equals(fullName));
            if (phoneOk && nameOk) return m;
        }
        return matches.size() == 1 ? matches.get(0) : null;
    }

    private static UnpaidAppointmentMatch pickSingleAppointment(
            List<UnpaidAppointmentMatch> matches, String phoneSuffix, String fullName) {
        if (matches.isEmpty()) return null;
        List<UnpaidAppointmentMatch> exact = matches.stream().filter(m -> {
            boolean phoneOk = phoneSuffix.isEmpty() || phoneSuffix9(m.getPhoneCanonical()).equals(phoneSuffix);
            boolean nameOk = fullName.isEmpty() || (m.getFullName() != null
                    && m.getFullName().trim().toLowerCase(java.util.Locale.ROOT).equals(fullName));
            return phoneOk && nameOk;
        }).toList();
        if (exact.size() == 1) return exact.get(0);
        return matches.size() == 1 ? matches.get(0) : null;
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
