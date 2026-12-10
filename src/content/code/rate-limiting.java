import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

class TokenBucket {
    private final double rate;       // tokens added per second
    private final double capacity;   // maximum burst
    private double tokens;
    private long last = System.nanoTime();

    TokenBucket(double rate, double capacity) {
        this.rate = rate;
        this.capacity = capacity;
        this.tokens = capacity;
    }

    synchronized boolean allow() {
        long now = System.nanoTime();
        tokens = Math.min(capacity, tokens + (now - last) / 1e9 * rate);
        last = now;
        if (tokens >= 1) {
            tokens -= 1;
            return true;
        }
        return false;                // respond 429 Too Many Requests
    }

    static final Map<String, TokenBucket> buckets = new ConcurrentHashMap<>();   // one per API key

    static boolean check(String apiKey) {
        return buckets.computeIfAbsent(apiKey, k -> new TokenBucket(4, 8)).allow();
    }

    public static void main(String[] args) {
        int allowed = 0;
        for (int i = 0; i < 10; i++) if (check("demo")) allowed++;
        System.out.println(allowed);   // 8: the burst, then 429s
    }
}
