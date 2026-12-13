package in.ujjwal.resumebuilderapi.security;

import in.ujjwal.resumebuilderapi.exception.TooManyRequestsException;
import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * A tiny in-memory "sliding window" rate limiter.
 * Example: check("send-resume:" + userId, 10, 3600) allows 10 calls per hour.
 * (For several servers you would move this to Redis; for one server this is enough.)
 */
@Component
public class RateLimiter {

    private final Map<String, Deque<Long>> hits = new ConcurrentHashMap<>();

    public void check(String key, int maxCalls, long windowSeconds) {
        long now = System.currentTimeMillis();
        long windowStart = now - windowSeconds * 1000;
        Deque<Long> times = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (times) {
            while (!times.isEmpty() && times.peekFirst() < windowStart) {
                times.pollFirst();
            }
            if (times.size() >= maxCalls) {
                throw new TooManyRequestsException("Too many requests. Please wait a bit and try again.");
            }
            times.addLast(now);
        }
    }

    /** Used by tests. */
    public void reset() {
        hits.clear();
    }
}
