package fu.fa26.sep490.g58.otcms_be.visit.service.impl;

import static org.junit.jupiter.api.Assertions.*;

import fu.fa26.sep490.g58.otcms_be.visit.model.entity.QueueEntryJpaEntity;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class UnifiedDoctorQueueOrderingTest {
    private static final UUID DOCTOR = UUID.randomUUID();
    private static final UUID ROOM = UUID.randomUUID();
    private static final LocalDate DAY = LocalDate.of(2026, 12, 7);

    private static QueueEntryJpaEntity exam(int number, long sortOrder, Instant enteredAt) {
        var entry = QueueEntryJpaEntity.waiting(UUID.randomUUID(), DOCTOR, ROOM, UUID.randomUUID(), DAY, number, enteredAt);
        entry.changeSortOrder(sortOrder);
        return entry;
    }

    private static QueueEntryJpaEntity review(int number, long sortOrder, Instant enteredAt) {
        var entry = QueueEntryJpaEntity.resultReview(UUID.randomUUID(), DOCTOR, ROOM, DAY, number, enteredAt);
        entry.changeSortOrder(sortOrder);
        return entry;
    }

    @Test
    void interleavesReviewFirstWhenNoPreviousCallOrLastWasExam() {
        var e1 = exam(1, 100, Instant.parse("2026-12-07T01:00:00Z"));
        var e2 = exam(2, 200, Instant.parse("2026-12-07T01:05:00Z"));
        var r1 = review(1, 150, Instant.parse("2026-12-07T01:10:00Z"));
        var r2 = review(3, 250, Instant.parse("2026-12-07T01:15:00Z"));

        var ordered = UnifiedDoctorQueueOrdering.interleaveWaiting(List.of(e1, e2, r1, r2));
        assertEquals(List.of(r1.getId(), e1.getId(), r2.getId(), e2.getId()),
                ordered.stream().map(QueueEntryJpaEntity::getId).toList());
        assertEquals(0, UnifiedDoctorQueueOrdering.peopleAhead(r1.getId(), List.of(e1, e2, r1, r2)));
        assertEquals(1, UnifiedDoctorQueueOrdering.peopleAhead(e1.getId(), List.of(e1, e2, r1, r2)));
        assertEquals(2, UnifiedDoctorQueueOrdering.peopleAhead(r2.getId(), List.of(e1, e2, r1, r2)));
        assertEquals(3, UnifiedDoctorQueueOrdering.peopleAhead(e2.getId(), List.of(e1, e2, r1, r2)));
    }

    @Test
    void interleavesExamFirstWhenLastCalledWasReview() {
        var calledReview = review(1, 50, Instant.parse("2026-12-07T01:00:00Z"));
        calledReview.call(Instant.parse("2026-12-07T01:20:00Z"));
        var e1 = exam(2, 100, Instant.parse("2026-12-07T01:05:00Z"));
        var r2 = review(3, 150, Instant.parse("2026-12-07T01:10:00Z"));

        var all = List.of(calledReview, e1, r2);
        var ordered = UnifiedDoctorQueueOrdering.interleaveWaiting(all);
        assertEquals(List.of(e1.getId(), r2.getId()),
                ordered.stream().map(QueueEntryJpaEntity::getId).toList());
        assertEquals(1, UnifiedDoctorQueueOrdering.peopleAhead(e1.getId(), all));
        assertEquals(2, UnifiedDoctorQueueOrdering.peopleAhead(r2.getId(), all));
    }
}

