class CircuitBreaker {
  constructor(maxFailures = 3, coolDownMs = 5000) {
    this.maxFailures = maxFailures;
    this.coolDownMs = coolDownMs;
    this.failures = 0;
    this.openedAt = null;      // null means closed
    this.trialRunning = false;
  }

  async call(fn, fallback) {
    const trial = this.openedAt !== null;
    if (trial) {
      const waiting = Date.now() - this.openedAt < this.coolDownMs;
      if (waiting || this.trialRunning) return fallback;       // open: fail fast
      this.trialRunning = true;                                // half-open: only this call may try
    }
    try {
      const result = await fn();
      if (trial || this.openedAt === null) {
        this.failures = 0;
        this.openedAt = null;                                  // closed again
      }
      return result;
    } catch {
      this.failures++;
      if (trial || this.failures >= this.maxFailures) this.openedAt = Date.now();   // (re)open
      return fallback;
    } finally {
      if (trial) this.trialRunning = false;
    }
  }
}

const payments = new CircuitBreaker();
const charge = async () => { throw new Error("payment service down"); };
for (let i = 0; i < 4; i++) await payments.call(charge, "try again later");
console.log(payments.openedAt !== null);   // true: open after 3 failures
