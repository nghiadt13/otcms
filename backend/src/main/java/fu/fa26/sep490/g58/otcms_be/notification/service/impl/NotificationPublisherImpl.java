package fu.fa26.sep490.g58.otcms_be.notification.service.impl;

import fu.fa26.sep490.g58.otcms_be.auth.service.NotificationRecipientDirectory;
import fu.fa26.sep490.g58.otcms_be.common.security.AccountRole;
import fu.fa26.sep490.g58.otcms_be.notification.model.*;
import fu.fa26.sep490.g58.otcms_be.notification.model.entity.NotificationJpaEntity;
import fu.fa26.sep490.g58.otcms_be.notification.repository.NotificationRepository;
import fu.fa26.sep490.g58.otcms_be.notification.service.NotificationPublisher;
import java.time.Clock;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

/** Never opens an independent transaction: source write, history and inbox inserts are atomic. */
@Service @Transactional(propagation = Propagation.MANDATORY)
public class NotificationPublisherImpl implements NotificationPublisher {
    private final NotificationRepository notifications;
    private final NotificationRecipientDirectory recipients;
    private final Clock clock;
    public NotificationPublisherImpl(NotificationRepository notifications, NotificationRecipientDirectory recipients, Clock clock) {
        this.notifications = notifications; this.recipients = recipients; this.clock = clock;
    }
    public void publish(UUID recipient, NotificationMessage message) {
        if (recipients.active(recipient)) insert(recipient, message);
    }
    public void publishToPatient(UUID profileId, NotificationMessage message) {
        recipients.patientAccount(profileId).ifPresent(id -> insert(id, message));
    }
    public void publishToRole(AccountRole role, NotificationMessage message) {
        recipients.activeAccounts(role).forEach(id -> insert(id, message));
    }
    public boolean publishOnce(UUID recipient, NotificationMessage message, String dedupeKey) {
        if (recipient == null || dedupeKey == null || dedupeKey.isBlank() || dedupeKey.length() > 120) {
            throw new IllegalArgumentException("A recipient and notification dedupe key are required");
        }
        return recipients.active(recipient) && insertIfAbsent(recipient, message, dedupeKey);
    }
    public int publishToRoleOnce(AccountRole role, NotificationMessage message, String eventKey) {
        if (role == null || eventKey == null || eventKey.isBlank() || eventKey.length() > 80) {
            throw new IllegalArgumentException("A role and notification event key are required");
        }
        return recipients.activeAccounts(role).stream()
                .mapToInt(recipient -> insertIfAbsent(recipient, message, eventKey + ":" + recipient) ? 1 : 0)
                .sum();
    }
    private void insert(UUID recipient, NotificationMessage message) {
        notifications.saveAndFlush(NotificationJpaEntity.create(recipient, message, clock.instant()));
    }
    private boolean insertIfAbsent(UUID recipient, NotificationMessage message, String dedupeKey) {
        return notifications.insertIfAbsent(UUID.randomUUID(), recipient, message.type(), message.title(),
                message.content(), message.relatedKind() == null ? null : message.relatedKind().name(),
                message.relatedId(), clock.instant(), dedupeKey) == 1;
    }
}
