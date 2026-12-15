package fu.fa26.sep490.g58.otcms_be.activitylog.repository;

import fu.fa26.sep490.g58.otcms_be.activitylog.model.ActivityLogEntry;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Repository;

@Repository
public class JpaActivityLogRepositoryAdapter implements ActivityLogRepository {
    private final ActivityLogJpaRepository queries;

    public JpaActivityLogRepositoryAdapter(ActivityLogJpaRepository queries) {
        this.queries = queries;
    }

    @Override
    public Page list(Criteria criteria) {
        String cursorId = criteria.cursorAt() == null ? "" : criteria.cursorId();
        List<ActivityLogJpaRepository.SafeActivityRow> rows = queries.findSafeCursorPage(
                criteria.from(), criteria.until(), criteria.category(),
                criteria.record(), criteria.actor(),
                criteria.cursorAt(), cursorId, criteria.size() + 1);
        boolean hasMore = rows.size() > criteria.size();
        List<ActivityLogEntry> items = (hasMore ? rows.subList(0, criteria.size()) : rows)
                .stream().map(JpaActivityLogRepositoryAdapter::toModel).toList();
        String nextCursor = hasMore && !items.isEmpty()
                ? encodeCursor(items.getLast())
                : null;
        return new Page(items, criteria.size(), nextCursor, hasMore);
    }

    @Override
    public Optional<ActivityLogEntry> find(String id) {
        return queries.findSafeById(id).map(JpaActivityLogRepositoryAdapter::toModel);
    }

    private static String encodeCursor(ActivityLogEntry entry) {
        String raw = entry.occurredAt().toString() + "|" + entry.id();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    private static ActivityLogEntry toModel(ActivityLogJpaRepository.SafeActivityRow row) {
        return new ActivityLogEntry(row.getId(), row.getOccurredAt(), row.getActorUsername(), row.getActorRole(),
                row.getCategory(), row.getAction(), null, row.getStatusAfter(), row.getRecordType(),
                row.getRecordLabel(), row.getReason(), row.getRecordCode(), null);
    }
}
