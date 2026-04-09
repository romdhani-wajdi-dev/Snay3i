const admin = require("firebase-admin");

// Initialize Firebase Admin globally to avoid re-initializing on hot functions
if (!admin.apps.length) {
  try {
    // We will parse the service account JSON stored safely in Vercel variables
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
  } catch (error) {
    console.error("Firebase Admin Initialization Error:", error);
  }
}

export default async function handler(req, res) {
  // Add CORS headers to allow requests from the React Native app
  res.setHeader("Access-Control-Allow-Credentials", true);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  // Handle preflight OPTIONS request
  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  // Ensure it's a POST request
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Only POST method is allowed." });
  }

  const { fcmToken, title, body, data } = req.body;

  if (!fcmToken || !title) {
    return res.status(400).json({ error: "Missing required fields: fcmToken, title" });
  }

  try {
    const payload = {
      token: fcmToken,
      notification: {
        title: title,
        body: body || ""
      },
      data: data || {}
    };

    const response = await admin.messaging().send(payload);
    console.log("Successfully sent message:", response);
    
    return res.status(200).json({ success: true, messageId: response });
  } catch (error) {
    console.error("Error sending FCM message:", error);
    return res.status(500).json({ error: error.message });
  }
}
