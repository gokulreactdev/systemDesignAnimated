class CircuitBreaker {
  constructor(maxFailures = 3, coolDownMs = 5000) {
    this.maxFailures = maxFailures;
    this.coolDownMs = coolDownMs;
    this.failures = 0;
    this.openedAt = null;
  }

  async call(fn, fallback) {
    if (this.openedAt !== null) {
      if (Date.now() - this.openedAt < this.coolDownMs) return fallback;   // open: fail fast
      // cool-down over: half-open, let this one call try
    }
    let result;
    try {
      result = await fn();
    } catch {
      this.failures++;
      if (this.openedAt !== null || this.failures >= this.maxFailures) {
        this.openedAt = Date.now();                                        // (re)open
      }
      return fallback;
    }
    this.failures = 0;
    this.openedAt = null;                                                  // closed again
    return result;
  }
}

const payments = new CircuitBreaker();
const charge = async () => { throw new Error("payment service down"); };
for (let i = 0; i < 4; i++) await payments.call(charge, "try again later");
console.log(payments.openedAt !== null);   // true: open after 3 failures
