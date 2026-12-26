from firebase_admin import exceptions, messaging   # 7.5 or newer for fid

def send_score(user_id, text):
    for d in db.devices_for(user_id):                 # one row per device
        message = messaging.Message(
            fid=d.installation_id,                    # older app versions: token=d.token
            # Android: a data message, which the app turns into a notification.
            # FCM ignores collapse_key on messages that have a notification part.
            data={"matchId": "m42", "title": "Match update", "body": text},
            android=messaging.AndroidConfig(collapse_key="score", priority="high", ttl=600),
            # iOS: a visible alert, shown by the system
            apns=messaging.APNSConfig(
                headers={"apns-collapse-id": "score", "apns-priority": "10"},
                payload=messaging.APNSPayload(
                    aps=messaging.Aps(alert=messaging.ApsAlert(title="Match update", body=text)))),
        )
        try:
            messaging.send(message)
        except messaging.UnregisteredError:
            # App removed or registration expired: stop sending to this device
            db.delete_device(d.id)
        except exceptions.FirebaseError:
            pass                                      # other failures: skip this device for now
