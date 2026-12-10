import java.util.function.Supplier;

class CircuitBreaker {
    private final int maxFailures;
    private final long coolDownMs;
    private int failures = 0;
    private Long openedAt = null;    // null means closed

    CircuitBreaker(int maxFailures, long coolDownMs) {
        this.maxFailures = maxFailures;
        this.coolDownMs = coolDownMs;
    }

    <T> T call(Supplier<T> fn, T fallback) {
        if (isOpen()) return fallback;                   // open: fail fast
        try {
            T result = fn.get();                         // no lock held during the slow call
            onSuccess();
            return result;
        } catch (RuntimeException e) {
            onFailure();
            return fallback;
        }
    }

    // once the cool-down is over this is false: half-open, so calls may try again
    private synchronized boolean isOpen() {
        return openedAt != null && System.currentTimeMillis() - openedAt < coolDownMs;
    }

    private synchronized void onSuccess() {
        failures = 0;
        openedAt = null;                                 // closed again
    }

    private synchronized void onFailure() {
        failures++;
        if (openedAt != null || failures >= maxFailures) {
            openedAt = System.currentTimeMillis();       // (re)open
        }
    }

    public static void main(String[] args) {
        CircuitBreaker payments = new CircuitBreaker(3, 5000);
        Supplier<String> charge = () -> { throw new IllegalStateException("payment service down"); };
        for (int i = 0; i < 4; i++) payments.call(charge, "try again later");
        System.out.println(payments.openedAt != null);   // true: open after 3 failures
    }
}
