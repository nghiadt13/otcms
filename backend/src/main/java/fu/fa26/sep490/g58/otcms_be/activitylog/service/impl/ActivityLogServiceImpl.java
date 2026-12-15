package fu.fa26.sep490.g58.otcms_be.activitylog.service.impl;

import fu.fa26.sep490.g58.otcms_be.activitylog.exception.ActivityLogOperationException;
import fu.fa26.sep490.g58.otcms_be.activitylog.model.ActivityLogEntry;
import fu.fa26.sep490.g58.otcms_be.activitylog.model.ActivityLogPage;
import fu.fa26.sep490.g58.otcms_be.activitylog.repository.ActivityLogRepository;
import fu.fa26.sep490.g58.otcms_be.activitylog.service.ActivityLogService;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Base64;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class ActivityLogServiceImpl implements ActivityLogService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final Set<String> CATEGORIES = Set.of("ACCOUNT", "STAFF_PROFILE", "STAFF_SHIFT", "ROOM",
        "SERVICE", "CONTENT", "ANNOUNCEMENT", "REVIEW", "PAYMENT", "RESULT_CORRECTION", "APPOINTMENT", "VISIT", "DIAGNOSTIC",
        "SCHEDULING", "LABORATORY", "BILLING", "CLINICAL");
    private final ActivityLogRepository reader;
    public ActivityLogServiceImpl(ActivityLogRepository reader) {
        this.reader = reader;
    }
    @Override
    public ActivityLogPage list(String from, String to, String action, String record, String actor,
        String cursor, int size) {
        try {
            String f = clean(from);
            String t = clean(to);
            LocalDate start = f.isEmpty() ? null : LocalDate.parse(f);
            LocalDate end = t.isEmpty() ? null : LocalDate.parse(t);
            String category = clean(action);
            String normalizedCursor = clean(cursor);
            if ((start != null && end != null && start.isAfter(end))
                || (start != null && start.getYear() >= 9999) || (end != null && end.getYear() >= 9999)
                || size < 1 || size > 100
                || (!category.isEmpty() && !CATEGORIES.contains(category))
                || clean(record).length() > 200 || clean(actor).length() > 200) {
                throw new IllegalArgumentException();
            }
            DecodedCursor decoded = normalizedCursor.isEmpty() ? null : decodeCursor(normalizedCursor);
            ActivityLogRepository.Page result = reader.list(new ActivityLogRepository.Criteria(
                start == null ? null : start.atStartOfDay(ZONE).toInstant(),
                end == null ? null : end.plusDays(1).atStartOfDay(ZONE).toInstant(),
                category, clean(record), clean(actor),
                decoded == null ? null : decoded.occurredAt(),
                decoded == null ? "" : decoded.id(),
                size));
            return new ActivityLogPage(result.items(), result.size(), result.nextCursor(), result.hasMore());
        }
        catch (java.time.DateTimeException | IllegalArgumentException ex) {
            throw new ActivityLogOperationException("MSG-54");
        }
    }

    private static DecodedCursor decodeCursor(String token) {
        if (token.length() > 256) throw new IllegalArgumentException();
        String raw = new String(Base64.getUrlDecoder().decode(token), StandardCharsets.UTF_8);
        int sep = raw.indexOf('|');
        if (sep <= 0 || sep == raw.length() - 1) throw new IllegalArgumentException();
        Instant occurredAt = Instant.parse(raw.substring(0, sep));
        String id = raw.substring(sep + 1);
        if (id.length() > 128) throw new IllegalArgumentException();
        return new DecodedCursor(occurredAt, id);
    }

    private record DecodedCursor(Instant occurredAt, String id) {}
    @Override
    public ActivityLogEntry detail(String id) {
        if (id == null || id.length() > 128 || !id.matches("[a-z_]+:[0-9a-fA-F-]{36}")) {
            throw new ActivityLogOperationException("MSG-50");
        }
        return reader.find(id).orElseThrow(() -> new ActivityLogOperationException("MSG-50"));
    }
    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
