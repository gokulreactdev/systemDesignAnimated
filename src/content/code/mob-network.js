// Retry network failures only, with exponential backoff and full jitter.
async function withRetry(block, { maxAttempts = 5, baseMs = 500, capMs = 8000 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await block();
    } catch (e) {
      // fetch rejects with a TypeError when the connection fails; HTTP errors are not retried
      if (!(e instanceof TypeError) || attempt >= maxAttempts) throw e;
      const ceiling = Math.min(capMs, baseMs * 2 ** (attempt - 1));
      await new Promise(resolve => setTimeout(resolve, Math.random() * ceiling));   // full jitter
    }
  }
}

async function pay(order) {
  // One key per payment, stored with the order, reused on every retry
  const key = order.idempotencyKey;
  return withRetry(async () => {
    const res = await fetch("https://api.example.com/charges", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ orderId: order.id, cents: order.cents }),
    });
    if (!res.ok) throw new Error(`Payment failed: HTTP ${res.status}`);
    return res.json();
  });
}
