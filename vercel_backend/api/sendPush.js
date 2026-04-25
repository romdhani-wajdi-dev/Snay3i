const admin = require("firebase-admin");

// Initialize Firebase Admin SDK once (persists across warm invocations)
if (!admin.apps.length) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    console.log("Firebase Admin initialized successfully.");
  } catch (error) {
    console.error("Firebase Admin Initialization Error:", error.message);
  }
}

// ⚠️  Must use module.exports — package.json has no "type":"module"
//     Using `export default` here caused a SyntaxError on every request.
module.exports = async function handler(req, res) {
  // CORS
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Only POST method is allowed." });
  }

  const { fcmToken, title, body, data } = req.body;

  if (!fcmToken || !title) {
    return res.status(400).json({ error: "Missing required fields: fcmToken and title." });
  }

  try {
    // FCM data-only message: ALL values in the `data` map MUST be strings.
    // Non-string values silently cause FCM to reject the message.
    const stringData = {
      title: String(title || ""),
      body: String(body || ""),
    };

    if (data && typeof data === "object") {
      Object.entries(data).forEach(([k, v]) => {
        stringData[k] = typeof v === "string" ? v : JSON.stringify(v);
      });
    }

    const payload = {
      token: fcmToken,

      // ✅ Visible notification payload — FCM auto-displays this when app is
      //    background OR completely killed, without needing the JS process.
      notification: {
        title: String(title || 'Snay3i'),
        body: String(body || ''),
      },

      // Data payload — available in onMessage (foreground) and setBackgroundMessageHandler
      data: stringData,

      android: {
        priority: 'high',
        ttl: 86400 * 1000,
        notification: {
          channelId: 'default',   // must match channel created in app
          sound: 'default',
          icon: 'ic_launcher',
          defaultSound: true,
        },
      },

      apns: {
        headers: {
          'apns-priority': '10',
          'apns-push-type': 'alert',  // 'alert' (not 'background') since we have a notification
        },
        payload: {
          aps: {
            alert: { title: String(title || 'Snay3i'), body: String(body || '') },
            sound: 'default',
            'content-available': 1,
          },
        },
      },
    };

    const messageId = await admin.messaging().send(payload);
    console.log("FCM send success:", messageId);
    return res.status(200).json({ success: true, messageId });
  } catch (error) {
    console.error("FCM send error:", error.code, error.message);
    return res.status(500).json({ error: error.message, code: error.code });
  }
};

