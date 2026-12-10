// Called for every delivery. The same message may arrive twice.
async function handle(message, db) {
  await db.transaction(async tx => {
    if (await tx.exists("processed", message.id)) return;   // duplicate: already done
    await chargeCustomer(message.orderId, message.amount);
    await tx.insert("processed", message.id);
  });
  // acknowledge only after the work is safely committed
  await message.ack();
}

async function consume(queue, db) {
  for (;;) {
    const msg = await queue.receive({ visibilityTimeout: 30 });
    try {
      await handle(msg, db);
    } catch (err) {
      if (msg.attempts >= 5) await queue.sendToDeadLetter(msg);
      // no ack: the message becomes visible again after 30 s
    }
  }
}
