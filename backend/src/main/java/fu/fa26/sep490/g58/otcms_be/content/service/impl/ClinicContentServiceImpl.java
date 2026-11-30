package fu.fa26.sep490.g58.otcms_be.content.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.common.storage.ObjectStoragePort;
import fu.fa26.sep490.g58.otcms_be.content.exception.ContentOperationException;
import fu.fa26.sep490.g58.otcms_be.content.model.AnnouncementInput;
import fu.fa26.sep490.g58.otcms_be.content.model.AnnouncementOptions;
import fu.fa26.sep490.g58.otcms_be.content.model.ClinicAnnouncement;
import fu.fa26.sep490.g58.otcms_be.content.model.ClinicContact;
import fu.fa26.sep490.g58.otcms_be.content.model.ContentPage;
import fu.fa26.sep490.g58.otcms_be.content.model.ContentType;
import fu.fa26.sep490.g58.otcms_be.content.model.WebsiteContent;
import fu.fa26.sep490.g58.otcms_be.content.model.WebsiteContentInput;
import fu.fa26.sep490.g58.otcms_be.content.model.WebsiteImage;
import fu.fa26.sep490.g58.otcms_be.content.repository.ClinicContentRepository;
import fu.fa26.sep490.g58.otcms_be.content.service.ClinicContentService;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationMessage;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static fu.fa26.sep490.g58.otcms_be.content.service.impl.ContentInputValidator.*;

@Service
@Transactional(readOnly = true)
public class ClinicContentServiceImpl implements ClinicContentService {
    private static final Set<String> STAFF = Set.of("ORTHOPEDIC_DOCTOR", "RECEPTIONIST", "IMAGING_TECHNICIAN", "LAB_TECHNICIAN");
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Logger log = LoggerFactory.getLogger(ClinicContentServiceImpl.class);
    private final ClinicContentRepository store;
    private final NotificationPublisher publisher;
    private final ObjectStoragePort storage;
    public ClinicContentServiceImpl(ClinicContentRepository store, NotificationPublisher publisher, ObjectStoragePort storage) {
        this.store = store;
        this.publisher = publisher;
        this.storage = storage;
    }
    @Override
    public ContentPage<WebsiteContent> list(String type, String q, int page, int size) {
        page(page, size);
        if (!blank(type)) {
            contentType(type);
        }
        return store.contents(new ClinicContentRepository.Filters(clean(type), text(q, 200, "MSG-54", false), "", null, null, page, size), false);
    }
    @Override
    public WebsiteContent detail(UUID id) {
        return store.content(id, false).orElseThrow(() -> missing());
    }
    @Override
    @Transactional
    public WebsiteContent create(WebsiteContentInput input, UUID actor) {
        actor(actor);
        var type = contentType(input.type());
        var now = Instant.now();
        var entry = store.insert(new WebsiteContent(UUID.randomUUID(), type, text(input.title(), 200, "MSG-69", true),
            "", body(type, input.body()), WebsiteImageValidator.imageId(input.imageUrl(), type, store), "PUBLISHED", now, now, actor, actor, null, 0));
        store.audit(actor, "CONTENT", "UPDATE_CONTENT", entry.id(), entry.title(), now);
        return entry;
    }
    @Override
    @Transactional
    public WebsiteContent update(UUID id, WebsiteContentInput input, UUID actor) {
        actor(actor);
        var current = detail(id);
        var now = Instant.now();
        var next = new WebsiteContent(id, current.type(), text(input.title(), 200, "MSG-69", true), "",
            body(current.type(), input.body()), WebsiteImageValidator.imageId(input.imageUrl(), current.type(), store), current.status(),
            current.publishedAt(), now, current.createdBy(), actor, current.publishedBy(), current.version() + 1);
        var saved = store.update(next, current.version());
        store.audit(actor, "CONTENT", "UPDATE_CONTENT", id, saved.title(), now);
        return saved;
    }
    @Override
    @Transactional
    public void deleteArticle(UUID id, UUID actor) {
        actor(actor);
        var article = detail(id);
        if (article.type() != ContentType.HEALTH_ARTICLE) {
            throw new ContentOperationException(ContentOperationException.Reason.INVALID_CONTENT);
        }
        if (!"PUBLISHED".equals(article.status())) return;
        var now = Instant.now();
        store.update(new WebsiteContent(id, article.type(), article.title(), article.summary(),
            article.body(), article.imageId(), "DRAFT", article.publishedAt(), now,
            article.createdBy(), actor, article.publishedBy(), article.version() + 1), article.version());
        store.audit(actor, "CONTENT", "UNPUBLISH_CONTENT", id, article.title(), now);
    }

    @Override
    @Transactional
    public WebsiteImage upload(byte[] bytes, String contentType) {
        if (bytes == null || bytes.length == 0 || bytes.length > 2 * 1024 * 1024 || !WebsiteImageValidator.validImage(bytes, contentType)) {
            throw new ContentOperationException(ContentOperationException.Reason.INVALID_CONTENT);
        }
        var id = UUID.randomUUID();
        var key = "website-images/" + id + "." + extension(contentType);
        storage.put(key, contentType, bytes);
        var image = new WebsiteImage(id, key, contentType, (long) bytes.length);
        try {
            store.image(image);
        }
        catch (RuntimeException exception) {
            try {
                storage.delete(key);
            }
            catch (RuntimeException cleanup) {
                log.warn("Could not remove orphan website image {}", key, cleanup);
            }
            throw exception;
        }
        return image;
    }
    @Override
    public WebsiteImage.Content image(UUID id) {
        var image = store.image(id).filter(meta -> meta.storageKey() != null).orElseThrow(() -> missing());
        byte[] bytes = storage.get(image.storageKey()).orElseThrow(() -> missing());
        return new WebsiteImage.Content(image.contentType(), bytes);
    }
    private static String extension(String contentType) {
        return "image/jpeg".equals(contentType) ? "jpg" : contentType.substring("image/".length());
    }
    @Override
    public WebsiteContent publicArticle(UUID id) {
        return store.content(id, true).filter(e -> e.type() == ContentType.HEALTH_ARTICLE).orElseThrow(() -> missing());
    }
    @Override
    public WebsiteContent publicAbout() {
        return store.latest(ContentType.ABOUT_PAGE).orElse(null);
    }
    @Override
    public ClinicContact publicContact() {
        return store.latest(ContentType.CLINIC_INFO).map(e -> (ClinicContact) e.body())
        .orElse(new ClinicContact("Phòng khám chấn thương chỉnh hình", "", "", "", List.of()));
    }
    @Override
    public List<WebsiteContent> publicArticles() {
        return publicArticles(0, 6).items();
    }

    @Override
    public ContentPage<WebsiteContent> publicArticles(int page, int size) {
        page(page, size);
        return store.contents(new ClinicContentRepository.Filters("HEALTH_ARTICLE", "", "", null, null, page, size), true);
    }
    @Override
    public AnnouncementOptions options() {
        // Every advertised group is delivered through the required notification service.
        return new AnnouncementOptions(List.of("PUBLIC", "PATIENT", "ORTHOPEDIC_DOCTOR", "RECEPTIONIST", "IMAGING_TECHNICIAN", "LAB_TECHNICIAN"),
            List.of("IN_APP"), List.of("create"));
    }
    @Override
    public ContentPage<ClinicAnnouncement> announcements(String q, String audience, String from, String to, int page, int size, boolean publicOnly) {
        page(page, size);
        if (!blank(audience) && !audience.equals("PUBLIC") && !audience.equals("PATIENT") && !STAFF.contains(audience)) {
            throw new ContentOperationException(ContentOperationException.Reason.INVALID_CRITERIA);
        }
        try {
            var start = blank(from) ? null : LocalDate.parse(from);
            var end = blank(to) ? null : LocalDate.parse(to);
            if (start != null && end != null && start.isAfter(end)) {
                throw new ContentOperationException(ContentOperationException.Reason.INVALID_CRITERIA);
            }
            // Years like +999999999 parse as dates but cannot be queried; treat them as bad criteria (MSG-54).
            if ((start != null && (start.getYear() < 1900 || start.getYear() >= 9999))
                || (end != null && (end.getYear() < 1900 || end.getYear() >= 9999))) {
                throw new ContentOperationException(ContentOperationException.Reason.INVALID_CRITERIA);
            }
            return store.announcements(new ClinicContentRepository.Filters("", text(q, 200, "MSG-54", false), clean(audience),
                start == null ? null : start.atStartOfDay(ZONE).toInstant(),
                end == null ? null : end.plusDays(1).atStartOfDay(ZONE).toInstant(), page, size), publicOnly);
        }
        catch (java.time.DateTimeException ex) {
            throw new ContentOperationException(ContentOperationException.Reason.INVALID_CRITERIA);
        }
    }
    @Override
    public ContentPage<ClinicAnnouncement> patientAnnouncements(int page, int size) {
        page(page, size);
        return store.patientAnnouncements(new ClinicContentRepository.Filters("", "", "", null, null, page, size));
    }
    @Override
    public ClinicAnnouncement announcement(UUID id, boolean publicOnly) {
        return store.announcement(id, publicOnly).orElseThrow(() -> missing());
    }
    @Override
    @Transactional
    public ClinicAnnouncement announce(AnnouncementInput input, UUID actor) {
        actor(actor);
        String title = text(input.title(), 200, "MSG-71", true), body = text(input.body(), 20000, "MSG-71", true);
        String audience = clean(input.audience());
        if ((!audience.equals("PUBLIC") && !audience.equals("PATIENT") && !STAFF.contains(audience))
            || input.channels() == null || !input.channels().equals(List.of("IN_APP"))) {
            throw new ContentOperationException(ContentOperationException.Reason.INVALID_ANNOUNCEMENT);
        }
        var now = Instant.now();
        var saved = store.insert(new ClinicAnnouncement(UUID.randomUUID(), title, body,
            STAFF.contains(audience) ? "STAFF" : audience, STAFF.contains(audience) ? audience : null,
            now, actor, null, 0));
        if (!audience.equals("PUBLIC")) {
            try {
                publisher.publishToRole(AccountRole.valueOf(audience.equals("ORTHOPEDIC_DOCTOR") ? "DOCTOR" : audience),
                    new NotificationMessage("CLINIC_ANNOUNCEMENT", title, body, null, null));
            }
            catch (RuntimeException exception) {
                throw new ContentOperationException(ContentOperationException.Reason.DELIVERY_UNAVAILABLE);
            }
        }
        store.audit(actor, "ANNOUNCEMENT", "CREATE_ANNOUNCEMENT", saved.id(), saved.title(), now);
        return saved;
    }
}
