// The queue and database are interfaces here; any real client (SQS, RabbitMQ, JDBC) fits the same shape.
interface Message { String id(); String orderId(); long amount(); int attempts(); void ack(); }
interface Queue { Message receive(int visibilityTimeoutSeconds); void sendToDeadLetter(Message m); }
interface Db { boolean exists(String table, String id); void insertIfAbsent(String table, String id); }
interface Payments { void charge(String orderId, long amount, String idempotencyKey); }

class Consumer {
    // Called for every delivery. The same message may arrive twice.
    static void handle(Message message, Db db, Payments payments) {
        if (!db.exists("processed", message.id())) {
            // We may crash before the next line, or handle two copies at once.
            // The payment provider charges only once per key, so both are safe.
            payments.charge(message.orderId(), message.amount(), message.id());
            db.insertIfAbsent("processed", message.id());
        }
        message.ack();                             // work done, now or by an earlier copy
    }

    static void consume(Queue queue, Db db, Payments payments) {
        while (true) {
            Message msg = queue.receive(30);
            try {
                handle(msg, db, payments);
            } catch (RuntimeException e) {
                if (msg.attempts() >= 5) {
                    queue.sendToDeadLetter(msg);
                    msg.ack();                     // it lives in the dead-letter queue now
                }
                // otherwise no ack: the message becomes visible again after 30 s
            }
        }
    }
}
