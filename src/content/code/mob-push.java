import com.google.firebase.messaging.*;

class ScorePush {
    // db is your device store: one row per device. Needs Admin SDK 9.10 or newer for setFid.
    static void sendScore(String userId, String text) {
        for (Device d : db.devicesFor(userId)) {
            Message message = Message.builder()
                .setFid(d.installationId())                       // older app versions: setToken(d.token())
                // Android: a data message, which the app turns into a notification.
                // FCM ignores the collapse key on messages that have a notification part.
                .putData("matchId", "m42")
                .putData("title", "Match update")
                .putData("body", text)
                .setAndroidConfig(AndroidConfig.builder()
                    .setCollapseKey("score")
                    .setPriority(AndroidConfig.Priority.HIGH)
                    .setTtl(10 * 60 * 1000)                       // milliseconds
                    .build())
                // iOS: a visible alert, shown by the system
                .setApnsConfig(ApnsConfig.builder()
                    .putHeader("apns-collapse-id", "score")
                    .putHeader("apns-priority", "10")
                    .setAps(Aps.builder()
                        .setAlert(ApsAlert.builder().setTitle("Match update").setBody(text).build())
                        .build())
                    .build())
                .build();
            try {
                FirebaseMessaging.getInstance().send(message);
            } catch (FirebaseMessagingException e) {
                // App removed or registration expired: stop sending to this device
                if (e.getMessagingErrorCode() == MessagingErrorCode.UNREGISTERED) {
                    db.deleteDevice(d.id());
                }
            }
        }
    }
}
