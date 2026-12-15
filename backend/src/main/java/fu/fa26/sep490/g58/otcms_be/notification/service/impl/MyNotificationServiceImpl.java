package fu.fa26.sep490.g58.otcms_be.notification.service.impl;

import fu.fa26.sep490.g58.otcms_be.common.security.AuthenticatedAccount;
import fu.fa26.sep490.g58.otcms_be.notification.exception.NotificationNotFoundException;
import fu.fa26.sep490.g58.otcms_be.notification.model.NotificationRelatedKind;
import fu.fa26.sep490.g58.otcms_be.notification.model.dto.NotificationDtos.*;
import fu.fa26.sep490.g58.otcms_be.notification.model.entity.NotificationJpaEntity;
import fu.fa26.sep490.g58.otcms_be.notification.repository.NotificationRepository;
import fu.fa26.sep490.g58.otcms_be.notification.service.*;
import java.time.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service @Transactional(readOnly = true)
public class MyNotificationServiceImpl implements MyNotificationService {
    private final NotificationRepository notifications;
    private final List<NotificationRelatedRecordResolver> resolvers;
    private final Clock clock;
    public MyNotificationServiceImpl(NotificationRepository notifications, List<NotificationRelatedRecordResolver> resolvers, Clock clock) {
        this.notifications = notifications; this.resolvers = List.copyOf(resolvers); this.clock = clock;
    }
    public NotificationPage list(AuthenticatedAccount actor, boolean unread, String cursor, int size) {
        int normalizedSize = Math.max(1, Math.min(100, size));
        DecodedCursor decoded = decodeCursor(cursor);
        List<NotificationJpaEntity> rows = find(actor.accountId(), unread, decoded, normalizedSize + 1);
        boolean hasMore = rows.size() > normalizedSize;
        List<NotificationJpaEntity> pageRows = hasMore ? rows.subList(0, normalizedSize) : rows;
        Map<NotificationRelatedKind, Set<UUID>> availableRecords = availableRecords(actor, pageRows);
        String nextCursor = hasMore && !pageRows.isEmpty()
                ? encodeCursor(pageRows.getLast())
                : null;
        return new NotificationPage(pageRows.stream().map(n -> item(n, availableRecords)).toList(),
                normalizedSize, nextCursor, hasMore);
    }

    private List<NotificationJpaEntity> find(UUID account, boolean unread, DecodedCursor cursor, int limit) {
        var pageLimit = PageRequest.of(0, limit);
        if (cursor == null) {
            return unread
                    ? notifications.findByRecipientAccountIdAndReadAtIsNullOrderByCreatedAtDescIdDesc(account, pageLimit)
                    : notifications.findByRecipientAccountIdOrderByCreatedAtDescIdDesc(account, pageLimit);
        }
        return unread
                ? notifications.findUnreadPageAfterCursor(account, cursor.createdAt(), cursor.id(), pageLimit)
                : notifications.findPageAfterCursor(account, cursor.createdAt(), cursor.id(), pageLimit);
    }

    private static DecodedCursor decodeCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) return null;
        if (cursor.length() > 256) throw new IllegalArgumentException("Invalid cursor");
        String raw = new String(java.util.Base64.getUrlDecoder().decode(cursor.trim()),
                java.nio.charset.StandardCharsets.UTF_8);
        int sep = raw.indexOf('|');
        if (sep <= 0 || sep == raw.length() - 1) throw new IllegalArgumentException("Invalid cursor");
        try {
            return new DecodedCursor(Instant.parse(raw.substring(0, sep)), UUID.fromString(raw.substring(sep + 1)));
        } catch (java.time.format.DateTimeParseException ex) {
            throw new IllegalArgumentException("Invalid cursor", ex);
        }
    }

    private static String encodeCursor(NotificationJpaEntity entity) {
        String raw = entity.getCreatedAt().toString() + "|" + entity.getId();
        return java.util.Base64.getUrlEncoder().withoutPadding()
                .encodeToString(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    private record DecodedCursor(Instant createdAt, UUID id) { }
    public UnreadCount unreadCount(AuthenticatedAccount actor) {
        return new UnreadCount(notifications.countByRecipientAccountIdAndReadAtIsNull(actor.accountId()));
    }
    @Transactional
    public Item markRead(AuthenticatedAccount actor, UUID id) {
        var notification = notifications.findOwnedForUpdate(id, actor.accountId()).orElseThrow(NotificationNotFoundException::new);
        if (notification.getReadAt() == null) {
            notification.markRead(clock.instant()); notifications.saveAndFlush(notification);
        }
        return item(notification, availableRecords(actor, List.of(notification)));
    }
    @Transactional
    public ReadAllResult readAll(AuthenticatedAccount actor) {
        return new ReadAllResult(notifications.markAllRead(actor.accountId(), clock.instant()));
    }
    private Map<NotificationRelatedKind, Set<UUID>> availableRecords(AuthenticatedAccount actor,
            List<NotificationJpaEntity> notificationsOnPage) {
        Map<NotificationRelatedKind, Set<UUID>> available = new EnumMap<>(NotificationRelatedKind.class);
        for (NotificationRelatedRecordResolver resolver : resolvers) {
            List<UUID> relatedIds = notificationsOnPage.stream()
                    .filter(n -> n.getRelatedKind() == resolver.kind())
                    .map(NotificationJpaEntity::getRelatedId).filter(Objects::nonNull).distinct().toList();
            if (!relatedIds.isEmpty()) available.put(resolver.kind(), resolver.available(actor, relatedIds));
        }
        return available;
    }

    private Item item(NotificationJpaEntity notification, Map<NotificationRelatedKind, Set<UUID>> availableRecords) {
        boolean read = notification.getReadAt() != null;
        RelatedRecord related = notification.getRelatedKind() == null ? null : new RelatedRecord(notification.getRelatedKind(),
                notification.getRelatedId(), availableRecords.getOrDefault(notification.getRelatedKind(), Set.of())
                        .contains(notification.getRelatedId()));
        return new Item(notification.getId(), notification.getTitle(), notification.getContent(),
                notification.getCreatedAt().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toOffsetDateTime(), read, related,
                read ? List.of() : List.of("markRead"));
    }
}
