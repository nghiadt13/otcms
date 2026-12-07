package fu.fa26.sep490.g58.otcms_be.common.web;

import fu.fa26.sep490.g58.otcms_be.config.ApiRateLimitProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/** Process-local fixed-window rate limiter for /api/v1/** endpoints. */
public class ApiRateLimitLimiter {
    private static final int CLEANUP_INTERVAL_REQUESTS = 32;
    private static final int MAX_CLEANUP_ENTRIES = 64;

    private final int readLimit;
    private final int writeLimit;
    private final int windowSeconds;
    private final Clock clock;
    private final ConcurrentHashMap<BucketKey, WindowState> windows = new ConcurrentHashMap<>();
    private final AtomicLong requestsSeen = new AtomicLong();
    private Iterator<Map.Entry<BucketKey, WindowState>> cleanupIterator;

    public ApiRateLimitLimiter(ApiRateLimitProperties properties, Clock clock) {
        this.readLimit = properties.getReadRequests();
        this.writeLimit = properties.getWriteRequests();
        this.windowSeconds = properties.getWindowSeconds();
        this.clock = clock;
    }

    public Decision acquire(Bucket bucket, String subjectKey) {
        Instant now = currentInstant();
        if (requestsSeen.incrementAndGet() % CLEANUP_INTERVAL_REQUESTS == 0) {
            cleanup(now);
        }

        int limit = bucket == Bucket.READ ? readLimit : writeLimit;
        long windowStart = Math.floorDiv(now.getEpochSecond(), windowSeconds) * windowSeconds;
        BucketKey key = new BucketKey(bucket, subjectKey);
        Holder holder = new Holder();

        windows.compute(key, (ignored, current) -> {
            if (current == null || current.windowStartEpochSecond != windowStart) {
                holder.allowed = true;
                holder.remaining = Math.max(0, limit - 1);
                return new WindowState(windowStart, 1);
            }
            if (current.count < limit) {
                int nextCount = current.count + 1;
                holder.allowed = true;
                holder.remaining = Math.max(0, limit - nextCount);
                return new WindowState(current.windowStartEpochSecond, nextCount);
            }
            holder.allowed = false;
            holder.remaining = 0;
            return current;
        });

        if (holder.allowed) {
            return new Decision(true, limit, holder.remaining, 0);
        }
        Instant reset = Instant.ofEpochSecond(windowStart + windowSeconds);
        Duration remaining = Duration.between(now, reset);
        long retryAfter = Math.max(1, remaining.getSeconds() + (remaining.getNano() > 0 ? 1 : 0));
        return new Decision(false, limit, 0, retryAfter);
    }

    synchronized int cleanup(Instant now) {
        int inspected = 0;
        while (inspected < MAX_CLEANUP_ENTRIES) {
            if (cleanupIterator == null || !cleanupIterator.hasNext()) {
                cleanupIterator = windows.entrySet().iterator();
                if (!cleanupIterator.hasNext()) break;
            }
            Map.Entry<BucketKey, WindowState> entry = cleanupIterator.next();
            inspected++;
            WindowState state = entry.getValue();
            if (now.getEpochSecond() >= state.windowStartEpochSecond + windowSeconds) {
                windows.remove(entry.getKey(), state);
            }
        }
        return inspected;
    }

    private Instant currentInstant() {
        Instant instant = clock == null ? null : clock.instant();
        return instant != null ? instant : Instant.now();
    }

    public enum Bucket { READ, WRITE }

    public record Decision(boolean allowed, int limit, int remaining, long retryAfterSeconds) { }

    private record BucketKey(Bucket bucket, String subjectKey) {
        private BucketKey {
            Objects.requireNonNull(bucket, "bucket");
            Objects.requireNonNull(subjectKey, "subjectKey");
        }
    }

    private record WindowState(long windowStartEpochSecond, int count) { }

    private static final class Holder {
        boolean allowed;
        int remaining;
    }
}
