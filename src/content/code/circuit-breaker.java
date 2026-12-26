import java.util.function.Supplier;

class CircuitBreaker {
    private final int maxFailures;
    private final long coolDownMs;
    private int failures = 0;
    private Long openedAt = null;    // null means closed
    private boolean trialRunning = false;

    CircuitBreaker(int maxFailures, long coolDownMs) {
        this.maxFailures = maxFailures;
        this.coolDownMs = coolDownMs;
    }

    <T> T call(Supplier<T> fn, T fallback) {
        boolean trial;
        synchronized (this) {
            trial = openedAt != null;
            if (trial) {
                boolean waiting = System.currentTimeMillis() - openedAt < coolDownMs;
                if (waiting || trialRunning) return fallback;    // open: fail fast
                trialRunning = true;                     // half-open: only this call may try
            }
        }
        boolean ok = false;
        try {
            T result = fn.get();                         // no lock held during the slow call
            ok = true;
            return result;
        } catch (RuntimeException e) {
            return fallback;
        } finally {
            record(ok, trial);
        }
    }

    private synchronized void record(boolean ok, boolean trial) {
        if (trial) trialRunning = false;
        if (!ok) {
            failures++;
            if (trial || failures >= maxFailures) openedAt = System.currentTimeMillis();   // (re)open
        } else if (trial || openedAt == null) {
            failures = 0;
            openedAt = null;                             // closed again
        }
    }

    public static void main(String[] args) {
        CircuitBreaker payments = new CircuitBreaker(3, 5000);
        Supplier<String> charge = () -> { throw new IllegalStateException("payment service down"); };
        for (int i = 0; i < 4; i++) payments.call(charge, "try again later");
        System.out.println(payments.openedAt != null);   // true: open after 3 failures
    }
}
