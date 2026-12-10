from firebase_admin import exceptions, messaging

def send_score(user_id, text):
    for t in db.tokens_for(user_id):                  # one row per device
        message = messaging.Message(
            token=t.value,
            notification=messaging.Notification(title="Match update", body=text),
            data={"matchId": "m42"},                  # the app fetches details itself
            android=messaging.AndroidConfig(collapse_key="score", priority="high", ttl=600),
            apns=messaging.APNSConfig(headers={"apns-collapse-id": "score", "apns-priority": "10"}),
        )
        try:
            messaging.send(message)
        except messaging.UnregisteredError:
            # App removed or token rotated: stop sending to this device
            db.delete_token(t.value)
        except exceptions.FirebaseError:
            pass                                      # other failures: skip this device for now
