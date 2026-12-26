// Retry network failures only, with exponential backoff and full jitter.
async function withRetry(block, { maxAttempts = 5, baseMs = 500, capMs = 8000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await block();
    } catch (e) {
      // fetch rejects with a TypeError when the connection fails, and an AbortError when time runs out.
      // HTTP errors are not retried here.
      const temporary = e instanceof TypeError || e.name === "AbortError";
      if (!temporary || attempt >= maxAttempts) throw e;
      const ceiling = Math.min(capMs, baseMs * 2 ** (attempt - 1));
      await new Promise(resolve => setTimeout(resolve, Math.random() * ceiling));   // full jitter
    }
  }
}

// Every request gets a deadline: fetch itself may wait forever.
async function withDeadline(ms, block) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await block(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function pay(order) {
  // One key per payment, stored with the order, reused on every retry
  const key = order.idempotencyKey;
  return withRetry(() => withDeadline(20_000, async signal => {
    const res = await fetch("https://api.example.com/charges", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ orderId: order.id, cents: order.cents }),
    });
    if (!res.ok) throw new Error(`Payment failed: HTTP ${res.status}`);
    return await res.json();
  }));
}
