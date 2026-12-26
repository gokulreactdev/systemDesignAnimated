// Called for every delivery. The same message may arrive twice.
async function handle(message, db) {
  if (!(await db.exists("processed", message.id))) {
    // We may crash before the next line, or handle two copies at once.
    // The payment provider charges only once per key, so both are safe.
    await chargeCustomer(message.orderId, message.amount, { idempotencyKey: message.id });
    await db.insertIfAbsent("processed", message.id);
  }
  await message.ack();                         // work done, now or by an earlier copy
}

async function consume(queue, db) {
  for (;;) {
    const msg = await queue.receive({ visibilityTimeout: 30 });
    try {
      await handle(msg, db);
    } catch (err) {
      if (msg.attempts >= 5) {
        await queue.sendToDeadLetter(msg);
        await msg.ack();                       // it lives in the dead-letter queue now
      }
      // otherwise no ack: the message becomes visible again after 30 s
    }
  }
}
