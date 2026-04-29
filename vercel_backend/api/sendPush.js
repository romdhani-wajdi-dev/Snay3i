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

// ── Security: Internal API secret for server-to-server calls ──
const INTERNAL_SECRET = process.env.INTERNAL_API_SECRET || "";

// ⚠️  Must use module.exports — package.json has no "type":"module"
module.exports = async function handler(req, res) {
  // ── CORS — restrict to known origins ──────────────────────
  const allowedOrigins = [
    "https://snay3i-admin-pnael.vercel.app",
    // Add other trusted origins here if needed
  ];
  const origin = req.headers.origin || "";
  if (allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  // For mobile app requests (no origin header), allow but require auth
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Internal-Secret"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Only POST method is allowed." });
  }

  // ── Authentication: Verify caller identity ────────────────
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const internalSecret = req.headers["x-internal-secret"];
  const isInternalCall =
    INTERNAL_SECRET && internalSecret && internalSecret === INTERNAL_SECRET;

  let callerUid = null;

  if (!isInternalCall) {
    // Require a valid Firebase ID Token from the mobile app
    if (!idToken) {
      return res
        .status(401)
        .json({ error: "Unauthorized: missing Authorization header." });
    }
    try {
      const decoded = await admin.auth().verifyIdToken(idToken);
      callerUid = decoded.uid;
    } catch (err) {
      console.error("Token verification failed:", err.code, err.message);
      return res
        .status(401)
        .json({ error: "Unauthorized: invalid or expired token." });
    }
  }

  // ── Input Validation ──────────────────────────────────────
  const { fcmToken, title, body, data } = req.body;

  if (!fcmToken || typeof fcmToken !== "string" || fcmToken.length > 300) {
    return res.status(400).json({ error: "Invalid or missing fcmToken." });
  }
  if (!title || typeof title !== "string" || title.length > 200) {
    return res.status(400).json({ error: "Invalid or missing title." });
  }
  if (body && (typeof body !== "string" || body.length > 500)) {
    return res.status(400).json({ error: "Invalid body." });
  }

  try {
    // FCM data-only message: ALL values in the `data` map MUST be strings.
    const stringData = {
      title: String(title || "").substring(0, 200),
      body: String(body || "").substring(0, 500),
    };

    if (data && typeof data === "object") {
      // Limit to 10 data keys to prevent abuse
      Object.entries(data)
        .slice(0, 10)
        .forEach(([k, v]) => {
          stringData[k] =
            typeof v === "string"
              ? v.substring(0, 200)
              : JSON.stringify(v).substring(0, 200);
        });
    }

    const payload = {
      token: fcmToken,

      // ✅ Visible notification payload — FCM auto-displays this when app is
      //    background OR completely killed, without needing the JS process.
      notification: {
        title: stringData.title,
        body: stringData.body,
      },

      // Data payload — available in onMessage (foreground) and setBackgroundMessageHandler
      data: stringData,

      android: {
        priority: "high",
        ttl: 86400 * 1000,
        notification: {
          channelId: "default", // must match channel created in app
          sound: "default",
          icon: "ic_launcher",
          defaultSound: true,
        },
      },

      apns: {
        headers: {
          "apns-priority": "10",
          "apns-push-type": "alert",
        },
        payload: {
          aps: {
            alert: {
              title: stringData.title,
              body: stringData.body,
            },
            sound: "default",
            "content-available": 1,
          },
        },
      },
    };

    const messageId = await admin.messaging().send(payload);
    console.log(
      "FCM send success:",
      messageId,
      callerUid ? `(caller: ${callerUid})` : "(internal)"
    );
    return res.status(200).json({ success: true, messageId });
  } catch (error) {
    console.error("FCM send error:", error.code, error.message);
    return res.status(500).json({ error: error.message, code: error.code });
  }
};
