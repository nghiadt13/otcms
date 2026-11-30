package fu.fa26.sep490.g58.otcms_be.review.service.impl;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditEntry;
import fu.fa26.sep490.g58.otcms_be.common.audit.AuditLogWriter;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessages;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;

import fu.fa26.sep490.g58.otcms_be.auth.service.PatientProfileDirectory;
import fu.fa26.sep490.g58.otcms_be.patient.exception.CareRelationshipException;
import fu.fa26.sep490.g58.otcms_be.patient.service.DependentProfileService;
import fu.fa26.sep490.g58.otcms_be.review.exception.ReviewOperationException;
import fu.fa26.sep490.g58.otcms_be.review.model.ReviewStatus;
import fu.fa26.sep490.g58.otcms_be.review.model.dto.ReviewDtos.*;
import fu.fa26.sep490.g58.otcms_be.review.model.entity.*;
import fu.fa26.sep490.g58.otcms_be.review.repository.*;
import fu.fa26.sep490.g58.otcms_be.review.service.*;
import fu.fa26.sep490.g58.otcms_be.visit.service.VisitReviewSourceService;
import jakarta.persistence.criteria.Predicate;
import java.time.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service @Transactional(readOnly = true)
public class ReviewServiceImpl implements ReviewService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    /** Trang tối đa khi size <= 100: giữ offset trong int của JPA, trang vượt quá vẫn được kéo về trang cuối. */
    static final int MAX_PAGE = 100_000;
    private final PatientReviewRepository reviews;
    private final AuditLogWriter audit;
    private final OwnPatientProfileService ownProfiles;
    private final PatientProfileDirectory profiles;
    private final VisitReviewSourceService visits;
    private final Clock clock;
    private final ReviewVisitContextService visitContext;
    private final NotificationPublisher notifications;
    private final DependentProfileService dependents;
    public ReviewServiceImpl(PatientReviewRepository reviews, AuditLogWriter audit,
            OwnPatientProfileService ownProfiles, PatientProfileDirectory profiles,
            VisitReviewSourceService visits, Clock clock, ReviewVisitContextService visitContext,
            NotificationPublisher notifications, DependentProfileService dependents) {
        this.reviews = reviews; this.audit = audit; this.ownProfiles = ownProfiles;
        this.profiles = profiles; this.visits = visits; this.clock = clock; this.visitContext = visitContext;
        this.notifications = notifications;
        this.dependents = dependents;
    }
    public Items<EligibleVisit> eligible(UUID accountId) {
        // New account without its own profile yet: nothing to review, not an error.
        if (profiles.findPatientProfile(accountId).isEmpty()) return new Items<>(List.of());
        var scope = reviewPatients(accountId);
        var reviewed = new HashSet<UUID>();
        for (UUID profileId : scope.keySet()) {
            reviews.findByPatientProfileIdOrderBySubmittedAtDescIdDesc(profileId)
                    .forEach(review -> reviewed.add(review.getVisitId()));
        }
        return new Items<>(scope.keySet().stream()
                .flatMap(profileId -> visits.closedVisits(profileId).stream()
                        .filter(visit -> profileId.equals(visit.patientProfileId())))
                .filter(visit -> "CLOSED".equals(visit.status()) && !reviewed.contains(visit.id()))
                .sorted(Comparator.comparing(VisitReviewSourceService.Source::arrivedAt).reversed()
                        .thenComparing(VisitReviewSourceService.Source::id))
                .map(visitContext::enrich)
                .map(visit -> new EligibleVisit(visit.id(), date(visit.arrivedAt()), visit.serviceName(),
                        scope.get(visit.patientProfileId())))
                .toList());
    }

    public PageItems<EligibleVisit> eligible(UUID accountId, int page, int size) {
        if (profiles.findPatientProfile(accountId).isEmpty())
            return new PageItems<>(List.of(), page, size, 0, 0);
        var scope = reviewPatients(accountId);
        final int scanSize = 100;
        long eligibleCount = 0;
        long requestedStart = (long) page * size;
        List<EligibleVisit> items = new java.util.ArrayList<>(size);
        int scanPage = 0;
        long totalCandidates;
        do {
            var candidates = visits.closedVisits(scope.keySet(), java.util.Set.of(),
                    PageRequest.of(scanPage, scanSize, Sort.by(Sort.Direction.DESC, "arrivedAt")
                            .and(Sort.by(Sort.Direction.ASC, "id"))));
            totalCandidates = candidates.getTotalElements();
            var visitIds = candidates.getContent().stream().map(VisitReviewSourceService.Source::id).toList();
            var reviewed = visitIds.isEmpty() ? java.util.Set.<UUID>of()
                    : new HashSet<>(reviews.findReviewedVisitIds(scope.keySet(), visitIds));
            for (var source : candidates.getContent()) {
                if (!"CLOSED".equals(source.status()) || reviewed.contains(source.id())) continue;
                if (eligibleCount >= requestedStart && items.size() < size) {
                    var visit = visitContext.enrich(source);
                    items.add(new EligibleVisit(visit.id(), date(visit.arrivedAt()), visit.serviceName(),
                            scope.get(visit.patientProfileId())));
                }
                eligibleCount++;
            }
            scanPage++;
        } while ((long) scanPage * scanSize < totalCandidates);
        int totalPages = (int) Math.ceil((double) eligibleCount / size);
        return new PageItems<>(items, page, size, eligibleCount, totalPages);
    }

    public Items<MyReview> mine(UUID accountId) {
        if (profiles.findPatientProfile(accountId).isEmpty()) return new Items<>(List.of());
        var scope = reviewPatients(accountId);
        return new Items<>(reviews.findByAuthorAccountIdOrderBySubmittedAtDescIdDesc(accountId).stream()
                .filter(review -> scope.containsKey(review.getPatientProfileId()))
                .map(review -> mine(review, scope.get(review.getPatientProfileId())))
                .toList());
    }

    public PageItems<MyReview> mine(UUID accountId, int page, int size) {
        if (profiles.findPatientProfile(accountId).isEmpty())
            return new PageItems<>(List.of(), page, size, 0, 0);
        var scope = reviewPatients(accountId);
        var result = reviews.findByAuthorAccountIdAndPatientProfileIdIn(accountId, scope.keySet(),
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "submittedAt", "id")));
        var items = result.getContent().stream()
                .map(review -> mine(review, scope.get(review.getPatientProfileId())))
                .toList();
        return new PageItems<>(items, result.getNumber(), result.getSize(), result.getTotalElements(),
                result.getTotalPages());
    }

    private Map<UUID, Patient> reviewPatients(UUID accountId) {
        var own = ownProfiles.requireOwnProfile(accountId);
        Map<UUID, Patient> scope = new LinkedHashMap<>();
        scope.put(own.id(), new Patient(own.fullName(), "SELF"));
        try {
            for (var dependent : dependents.list(accountId).items()) {
                if ("CONFIRMED".equals(dependent.linkStatus())) {
                    scope.putIfAbsent(dependent.patientProfileId(),
                            new Patient(dependent.fullName(), dependent.relationship()));
                }
            }
        } catch (CareRelationshipException denied) {
            throw new ReviewOperationException(403, "MSG-56");
        }
        return scope;
    }

    @Transactional
    public MyReview submit(UUID accountId, SubmitReviewRequest request) {
        var errors = new ArrayList<FieldError>();
        if (request == null || request.rating() == null || request.rating() < 1 || request.rating() > 5)
            errors.add(new FieldError("rating", "MSG-57"));
        if (request == null || !validText(request.text(), 10)) errors.add(new FieldError("text", "MSG-57"));
        if (request == null || request.visitId() == null) errors.add(new FieldError("visitId", "MSG-57"));
        if (!errors.isEmpty()) throw new ReviewOperationException(400, "MSG-57", errors);
        var scope = reviewPatients(accountId);
        var visit = visits.find(request.visitId()).filter(v -> scope.containsKey(v.patientProfileId()))
                .orElseThrow(() -> new ReviewOperationException(403, "MSG-56"));
        if (!"CLOSED".equals(visit.status()) || reviews.existsByVisitId(visit.id())) conflict();
        var now = clock.instant();
        var review = PatientReviewJpaEntity.submit(visit.id(), visit.patientProfileId(), accountId,
                request.rating(), request.text().trim(), now);
        reviews.saveAndFlush(review);
        recordModeration(review, "SUBMIT", null, accountId, now);
        var context = visitContext.enrich(visit);
        notifications.publishToRole(fu.fa26.sep490.g58.otcms_be.common.security.AccountRole.ADMIN,
                NotificationMessages.reviewSubmitted(review.getId(), visit.arrivedAt(), context.doctorName(), request.rating()));
        return mine(review, scope.get(visit.patientProfileId()));
    }
    public PublicReviewPage published(int page, int size, String sort) {
        var spec = (Specification<PatientReviewJpaEntity>) (r, q, b) -> b.equal(r.get("status"), ReviewStatus.PUBLISHED);
        var result = page(spec, page, size, sort, "submittedAt,desc");
        var items = result.getContent().stream().map(r -> new PublicReview(r.getId(), r.getRating(),
                r.getContent(), time(r.getSubmittedAt()), r.getReplyText())).toList();
        var summary = new Summary(Math.round(reviews.averageRating(ReviewStatus.PUBLISHED) * 10.0) / 10.0,
                reviews.countByStatus(ReviewStatus.PUBLISHED));
        return new PublicReviewPage(items, result.getNumber(), result.getSize(), result.getTotalElements(),
                Math.max(1, result.getTotalPages()), summary);
    }
    public ReviewListPage list(String status, Integer rating, Boolean replied, LocalDate from, LocalDate to,
            int page, int size, String sort) {
        ReviewStatus state = null;
        try { if (status != null && !status.isBlank()) state = ReviewStatus.valueOf(status); }
        catch (IllegalArgumentException invalid) { throw new ReviewOperationException(400, "MSG-54"); }
        if ((rating != null && (rating < 1 || rating > 5)) || (from != null && to != null && from.isAfter(to))
                || LocalDate.MAX.equals(to) || yearOutOfRange(from) || yearOutOfRange(to))
            throw new ReviewOperationException(400, "MSG-54");
        var filterState = state;
        Specification<PatientReviewJpaEntity> spec = (r, q, b) -> {
            var filters = new ArrayList<Predicate>();
            if (filterState != null) filters.add(b.equal(r.get("status"), filterState));
            if (rating != null) filters.add(b.equal(r.get("rating"), rating));
            if (replied != null) filters.add(replied ? b.isNotNull(r.get("replyText")) : b.isNull(r.get("replyText")));
            if (from != null) filters.add(b.greaterThanOrEqualTo(r.get("submittedAt"), from.atStartOfDay(ZONE).toInstant()));
            if (to != null) filters.add(b.lessThan(r.get("submittedAt"), to.plusDays(1).atStartOfDay(ZONE).toInstant()));
            return b.and(filters.toArray(Predicate[]::new));
        };
        var result = page(spec, page, size, sort, "submittedAt,desc");
        var counts = new Counts(reviews.countByStatus(ReviewStatus.PENDING), reviews.countByStatus(ReviewStatus.PUBLISHED),
                reviews.countByStatus(ReviewStatus.HIDDEN), reviews.count());
        return new ReviewListPage(result.getContent().stream().map(this::item).toList(), result.getNumber(),
                result.getSize(), result.getTotalElements(), Math.max(1, result.getTotalPages()), counts);
    }
    public ReviewDetail detail(UUID id) { return detail(require(id)); }
    @Transactional
    public ReviewDetail decide(UUID id, UUID actorId, String action) {
        var review = require(id);
        var from = review.getStatus();
        ReviewStatus target;
        switch (action) {
            case "APPROVE" -> { if (from != ReviewStatus.PENDING) conflict(); target = ReviewStatus.PUBLISHED; }
            case "HIDE" -> { if (from == ReviewStatus.HIDDEN) conflict(); target = ReviewStatus.HIDDEN; }
            case "UNHIDE" -> { if (from != ReviewStatus.HIDDEN) conflict(); target = ReviewStatus.PUBLISHED; }
            default -> throw new ReviewOperationException(409, "MSG-56");
        }
        var now = clock.instant();
        review.changeStatus(target, now);
        reviews.saveAndFlush(review);
        recordModeration(review, action, from, actorId, now);
        return detail(review);
    }
    @Transactional
    public ReviewDetail reply(UUID id, UUID actorId, ReplyRequest request) {
        if (request == null || !validText(request.text(), 1)) throw new ReviewOperationException(400, "MSG-57",
                List.of(new FieldError("text", "MSG-57")));
        var review = require(id);
        var action = review.getReplyText() == null ? "REPLY" : "EDIT_REPLY";
        var now = clock.instant();
        review.reply(request.text().trim(), actorId, now);
        reviews.saveAndFlush(review);
        recordModeration(review, action, review.getStatus(), actorId, now);
        return detail(review);
    }
    private void recordModeration(PatientReviewJpaEntity review, String action, ReviewStatus from, UUID actor, Instant now) {
        String replyText = "REPLY".equals(action) || "EDIT_REPLY".equals(action) ? review.getReplyText() : null;
        audit.record(AuditEntry.builder("patient_review_moderation_history", "REVIEW", action, "PATIENT_REVIEW")
                .entityId(review.getId()).actorAccountId(actor).actorType("ACCOUNT").visibleInActivityLog(false)
                .beforeState(new ModerationState(from == null ? null : from.name(), null))
                .afterState(new ModerationState(review.getStatus().name(), replyText)).occurredAt(now).build());
    }
    public record ModerationState(String status, String replyText) { }
    private Page<PatientReviewJpaEntity> page(Specification<PatientReviewJpaEntity> spec, int page, int size,
            String sort, String defaultSort) {
        var parts = (sort == null || sort.isBlank() ? defaultSort : sort).split(",", -1);
        if (parts.length != 2 || !Set.of("submittedAt", "rating").contains(parts[0])
                || !Set.of("asc", "desc").contains(parts[1])) throw new ReviewOperationException(400, "MSG-54");
        int normalizedSize = Math.min(100, Math.max(1, size));
        var ordering = Sort.by(Sort.Direction.fromString(parts[1]), parts[0]).and(Sort.by(Sort.Direction.DESC, "id"));
        var result = reviews.findAll(spec, PageRequest.of(Math.min(MAX_PAGE, Math.max(0, page)), normalizedSize, ordering));
        if (result.getTotalPages() > 0 && result.getNumber() >= result.getTotalPages())
            return reviews.findAll(spec, PageRequest.of(result.getTotalPages() - 1, normalizedSize, ordering));
        if (result.getTotalElements() == 0 && result.getNumber() != 0)
            return new PageImpl<>(List.of(), PageRequest.of(0, normalizedSize, ordering), 0);
        return result;
    }
    private PatientReviewJpaEntity require(UUID id) {
        return reviews.findById(id).orElseThrow(() -> new ReviewOperationException(404, "MSG-50"));
    }
    private MyReview mine(PatientReviewJpaEntity review, Patient patient) {
        var source = source(review);
        return new MyReview(review.getId(), review.getVisitId(), date(source.arrivedAt()), review.getRating(),
                review.getContent(), review.getStatus(), review.getReplyText(), time(review.getSubmittedAt()), patient);
    }
    private ReviewListItem item(PatientReviewJpaEntity r) {
        var source = source(r);
        String name = profiles.findProfile(r.getPatientProfileId()).map(PatientProfileDirectory.ProfileRecord::fullName).orElse("");
        return new ReviewListItem(r.getId(), time(r.getSubmittedAt()), name, r.getRating(), r.getContent(), r.getStatus(),
                r.getReplyText() != null, new Visit(date(source.arrivedAt()), source.doctorName(), source.serviceName()), actions(r));
    }
    private ReviewDetail detail(PatientReviewJpaEntity r) {
        var item = item(r);
        return new ReviewDetail(item.id(), item.submittedAt(), item.patientName(), item.rating(), item.content(),
                item.status(), item.replied(), item.visit(), item.allowedActions(), r.getReplyText() == null ? null
                        : new Reply(r.getReplyText(), time(r.getRepliedAt())));
    }
    private VisitReviewSourceService.Source source(PatientReviewJpaEntity r) {
        return visitContext.enrich(visits.find(r.getVisitId()).orElseThrow(() -> new ReviewOperationException(404, "MSG-50")));
    }
    public static List<String> actions(PatientReviewJpaEntity r) {
        String reply = r.getReplyText() == null ? "reply" : "editReply";
        return switch (r.getStatus()) {
            case PENDING -> List.of("approve", "hide", reply);
            case PUBLISHED -> List.of("hide", reply);
            case HIDDEN -> List.of("unhide", reply);
        };
    }
    /** Năm ảo (vd +999999999) vượt miền timestamp của DB; bộ lọc ngày chỉ nhận năm 1900-2200. */
    private static boolean yearOutOfRange(LocalDate date) {
        return date != null && (date.getYear() < 1900 || date.getYear() > 2200);
    }
    private static boolean validText(String text, int minimum) {
        if (text == null) return false;
        String value = text.trim();
        int length = value.codePointCount(0, value.length());
        return length >= minimum && length <= 1000;
    }
    private static void conflict() { throw new ReviewOperationException(409, "MSG-56"); }
    private static LocalDate date(Instant instant) { return instant.atZone(ZONE).toLocalDate(); }
    private static OffsetDateTime time(Instant instant) { return instant.atZone(ZONE).toOffsetDateTime(); }
}
