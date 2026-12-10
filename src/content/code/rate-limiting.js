class TokenBucket {
  constructor(rate, capacity) {
    this.rate = rate;              // tokens added per second
    this.capacity = capacity;      // maximum burst
    this.tokens = capacity;
    this.last = performance.now() / 1000;
  }

  allow() {
    const now = performance.now() / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + (now - this.last) * this.rate);
    this.last = now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return true;
    }
    return false;                  // respond 429 Too Many Requests
  }
}

const buckets = new Map();         // one bucket per API key

function check(apiKey) {
  if (!buckets.has(apiKey)) buckets.set(apiKey, new TokenBucket(4, 8));
  return buckets.get(apiKey).allow();
}

const results = Array.from({ length: 10 }, () => check("demo"));
console.log(results.filter(Boolean).length);   // 8: the burst, then 429s
