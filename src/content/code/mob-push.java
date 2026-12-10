import com.google.firebase.messaging.*;

class ScorePush {
    // db is your token store: one row per device
    static void sendScore(String userId, String text) {
        for (DeviceToken t : db.tokensFor(userId)) {
            Message message = Message.builder()
                .setToken(t.value())
                .setNotification(Notification.builder().setTitle("Match update").setBody(text).build())
                .putData("matchId", "m42")                        // the app fetches details itself
                .setAndroidConfig(AndroidConfig.builder()
                    .setCollapseKey("score")
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .setTtl(10 * 60 * 1000)                       // milliseconds
                    .build())
                .setApnsConfig(ApnsConfig.builder()
                    .putHeader("apns-collapse-id", "score")
                    .putHeader("apns-priority", "10")
                    .setAps(Aps.builder().build())
                    .build())
                .build();
            try {
                FirebaseMessaging.getInstance().send(message);
            } catch (FirebaseMessagingException e) {
                // App removed or token rotated: stop sending to this device
                if (e.getMessagingErrorCode() == MessagingErrorCode.UNREGISTERED) {
                    db.deleteToken(t.value());
                }
            }
        }
    }
}
