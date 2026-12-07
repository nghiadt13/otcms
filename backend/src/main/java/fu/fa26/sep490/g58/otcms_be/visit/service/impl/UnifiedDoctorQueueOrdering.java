package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * Single source of truth for ordering a doctor room's unified queue (EXAM + RESULT_REVIEW)
 * using 1:1 interleaving. Used by callNext, unified room queue listing, and patient progress peopleAhead.
 */
final class UnifiedDoctorQueueOrdering {
    private static final Comparator<QueueEntryJpaEntity> QUEUE_ORDER = Comparator
            .comparingLong(QueueEntryJpaEntity::getSortOrder)
            .thenComparing(QueueEntryJpaEntity::getEnteredAt, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(QueueEntryJpaEntity::getId, Comparator.nullsLast(Comparator.naturalOrder()));

    private UnifiedDoctorQueueOrdering() { }

    static boolean startWithExam(List<QueueEntryJpaEntity> todayEntries) {
        String lastCalledStage = todayEntries.stream()
                .filter(q -> q.getCalledAt() != null)
                .max(Comparator.comparing(QueueEntryJpaEntity::getCalledAt))
                .map(QueueEntryJpaEntity::getStage)
                .orElse(null);
        return QueueEntryJpaEntity.STAGE_RESULT_REVIEW.equals(lastCalledStage);
    }

    static List<QueueEntryJpaEntity> interleaveWaiting(List<QueueEntryJpaEntity> todayEntries) {
        List<QueueEntryJpaEntity> reviewWaiting = todayEntries.stream()
                .filter(q -> QueueEntryJpaEntity.STAGE_RESULT_REVIEW.equals(q.getStage()))
                .filter(q -> "WAITING".equals(q.getStatus()))
                .sorted(QUEUE_ORDER)
                .toList();
        List<QueueEntryJpaEntity> examWaiting = todayEntries.stream()
                .filter(q -> QueueEntryJpaEntity.STAGE_EXAM.equals(q.getStage()))
                .filter(q -> "WAITING".equals(q.getStatus()))
                .sorted(QUEUE_ORDER)
                .toList();

        List<QueueEntryJpaEntity> result = new ArrayList<>(reviewWaiting.size() + examWaiting.size());
        int reviewIndex = 0;
        int examIndex = 0;
        boolean pickExam = startWithExam(todayEntries);

        while (reviewIndex < reviewWaiting.size() || examIndex < examWaiting.size()) {
            if (pickExam) {
                if (examIndex < examWaiting.size()) {
                    result.add(examWaiting.get(examIndex++));
                } else if (reviewIndex < reviewWaiting.size()) {
                    result.add(reviewWaiting.get(reviewIndex++));
                }
            } else {
                if (reviewIndex < reviewWaiting.size()) {
                    result.add(reviewWaiting.get(reviewIndex++));
                } else if (examIndex < examWaiting.size()) {
                    result.add(examWaiting.get(examIndex++));
                }
            }
            pickExam = !pickExam;
        }
        return result;
    }

    static QueueEntryJpaEntity nextWaiting(List<QueueEntryJpaEntity> todayEntries) {
        List<QueueEntryJpaEntity> waiting = interleaveWaiting(todayEntries);
        return waiting.isEmpty() ? null : waiting.getFirst();
    }

    static List<QueueEntryJpaEntity> orderForDisplay(List<QueueEntryJpaEntity> todayEntries) {
        List<QueueEntryJpaEntity> serving = todayEntries.stream()
                .filter(q -> "CALLED".equals(q.getStatus()) || "IN_EXAMINATION".equals(q.getStatus()))
                .sorted(Comparator.comparing((QueueEntryJpaEntity q) -> !"CALLED".equals(q.getStatus()))
                        .thenComparing(QUEUE_ORDER))
                .toList();
        List<QueueEntryJpaEntity> waiting = interleaveWaiting(todayEntries);
        List<QueueEntryJpaEntity> absent = todayEntries.stream()
                .filter(q -> "ABSENT".equals(q.getStatus()))
                .sorted(QUEUE_ORDER)
                .toList();
        List<QueueEntryJpaEntity> result = new ArrayList<>(serving.size() + waiting.size() + absent.size());
        result.addAll(serving);
        result.addAll(waiting);
        result.addAll(absent);
        return result;
    }

    static int peopleAhead(UUID entryId, List<QueueEntryJpaEntity> todayEntries) {
        if (entryId == null || todayEntries.isEmpty()) return 0;
        QueueEntryJpaEntity target = todayEntries.stream()
                .filter(q -> entryId.equals(q.getId()))
                .findFirst()
                .orElse(null);
        if (target == null || !"WAITING".equals(target.getStatus())) return 0;
        int serving = (int) todayEntries.stream()
                .filter(q -> "CALLED".equals(q.getStatus()) || "IN_EXAMINATION".equals(q.getStatus()))
                .count();
        List<QueueEntryJpaEntity> waiting = interleaveWaiting(todayEntries);
        for (int i = 0; i < waiting.size(); i++) {
            if (entryId.equals(waiting.get(i).getId())) {
                return serving + i;
            }
        }
        return 0;
    }
}

