// The queue and database are interfaces here; any real client (SQS, RabbitMQ, JDBC) fits the same shape.
interface Message { String id(); String orderId(); long amount(); int attempts(); void ack(); }
interface Queue { Message receive(int visibilityTimeoutSeconds); void sendToDeadLetter(Message m); }
interface Tx { boolean exists(String table, String id); void insert(String table, String id); }
interface Db { void transaction(java.util.function.Consumer<Tx> work); }

class Consumer {
    // Called for every delivery. The same message may arrive twice.
    static void handle(Message message, Db db) {
        db.transaction(tx -> {
            if (tx.exists("processed", message.id())) return;   // duplicate: already done
            chargeCustomer(message.orderId(), message.amount());
            tx.insert("processed", message.id());
        });
        // acknowledge only after the work is safely committed
        message.ack();
    }

    static void consume(Queue queue, Db db) {
        while (true) {
            Message msg = queue.receive(30);
            try {
                handle(msg, db);
            } catch (RuntimeException e) {
                if (msg.attempts() >= 5) queue.sendToDeadLetter(msg);
                // no ack: the message becomes visible again after 30 s
            }
        }
    }

    static void chargeCustomer(String orderId, long amount) { /* call the payment provider */ }
}
