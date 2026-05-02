const admin = require("firebase-admin");

if (!admin.apps.length) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  } catch (e) {
    console.error("Firebase Admin init error:", e.message);
  }
}

const GEMINI_API_KEY   = process.env.GEMINI_API_KEY || "";
const CRON_SECRET      = process.env.CRON_SECRET    || "";
const AUTOPILOT_THRESHOLD = 90;
const OWNER_PHONE      = "51764156";
const COIN_RATE_DT     = 1;

// ── Guard: only allow Vercel cron or our secret ────────────────
function isAuthorized(req) {
  const cronHeader = req.headers["x-vercel-cron-signature"] || req.headers["x-vercel-cron"];
  const secretHeader = req.headers["x-cron-secret"];
  return cronHeader || (CRON_SECRET && secretHeader === CRON_SECRET);
}

// ── Gemini Vision: analyze receipt image ──────────────────────
async function analyzeReceiptImage(imageUrl, coinsRequested) {
  if (!GEMINI_API_KEY || !imageUrl) return null;
  try {
    let base64, mimeType;

    // Handle base64 data URIs stored in Firestore (data:image/jpeg;base64,...)
    if (imageUrl.startsWith("data:")) {
      const commaIdx = imageUrl.indexOf(",");
      if (commaIdx === -1) return null;
      const meta = imageUrl.substring(5, commaIdx);
      mimeType = meta.split(";")[0] || "image/jpeg";
      base64 = imageUrl.substring(commaIdx + 1);
    } else {
      const imgResp = await fetch(imageUrl);
      if (!imgResp.ok) return null;
      const buffer  = await imgResp.arrayBuffer();
      base64  = Buffer.from(buffer).toString("base64");
      mimeType = imgResp.headers.get("content-type") || "image/jpeg";
    }
    const expectedDT = coinsRequested * COIN_RATE_DT;

    const prompt = `You are verifying a Tunisian D17/Flouci payment receipt.
Owner's number: ${OWNER_PHONE}
Claimed payment: ${expectedDT} DT for ${coinsRequested} coin(s).
Check: Is it real D17/Flouci? Recipient = ${OWNER_PHONE}? Amount = ${expectedDT} DT? Status = completed?
Respond ONLY with JSON:
{"isValidReceipt":true,"isCorrectRecipient":true,"isCorrectAmount":true,"isCompleted":true,"looksAuthentic":true,"confidence":95,"reason":"explanation"}`;

    const url  = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ inlineData: { mimeType, data: base64 } }, { text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 200 },
      }),
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch (e) {
    console.error("analyzeReceiptImage:", e.message);
    return null;
  }
}

// ── Fraud score (rule-based) ───────────────────────────────────
function fraudScore(user, recharges) {
  let score = 0; const reasons = [];
  const coins    = user.coins || 0;
  const approved = recharges.filter(r => r.status === "approved");
  const deposited = approved.reduce((s, r) => s + (r.coinsRequested || 0), 0);
  const rejected = recharges.filter(r => r.status === "rejected").length;
  const pending  = recharges.filter(r => r.status === "pending").length;
  if (coins > deposited + 5 && deposited === 0) { score += 40; reasons.push(`${coins} coins, 0 deposits`); }
  else if (coins > deposited + 10)              { score += 25; reasons.push(`${coins} coins, only ${deposited} deposited`); }
  if (rejected >= 3) { score += 20; reasons.push(`${rejected} rejected attempts`); }
  if (pending >= 2)  { score += 10; reasons.push(`${pending} simultaneous pending`); }
  return { score: Math.min(score, 100), reasons };
}

// ── Write admin alert ─────────────────────────────────────────
async function writeAlert(db, type, subject, reason, docId) {
  try {
    await db.collection("adminAlerts").add({
      type, subject, reason, docId: docId || null, read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (e) { console.error("writeAlert:", e.message); }
}

// ═════════════════════════════════════════════════════════════
module.exports = async function handler(req, res) {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const db  = admin.firestore();
  const now = new Date().toISOString();
  const log = { rechargesProcessed: 0, refundsProcessed: 0, usersBanned: 0, alerts: 0 };

  console.log("=== AUTO-PILOT CRON STARTED ===", now);

  try {
    // ── 1. FRAUD SCAN: auto-ban HIGH risk users ────────────────
    const [usersSnap, allRechargesSnap] = await Promise.all([
      db.collection("users").get(),
      db.collection("rechargeRequests").get(),
    ]);
    const rechargesByUser = {};
    allRechargesSnap.forEach(d => {
      const r = d.data();
      if (!rechargesByUser[r.userId]) rechargesByUser[r.userId] = [];
      rechargesByUser[r.userId].push(r);
    });
    for (const d of usersSnap.docs) {
      const user = { id: d.id, ...d.data() };
      if (!user.coins || user.coins < 2) continue;
      if (user.isBanned || user.aiWhitelisted) continue;
      const { score, reasons } = fraudScore(user, rechargesByUser[user.id] || []);
      if (score >= 70) {
        const reason = `AI Auto-ban (cron): ${reasons.join("; ")}`;
        await db.collection("users").doc(user.id).update({ isBanned: true, bannedAt: now, banReason: reason });
        await db.collection("blacklist").doc(user.id).set({
          uid: user.id, email: user.email || "", name: user.fullName || "Unknown",
          reason, bannedBy: "AI-Autopilot-Cron", bannedAt: now,
        });
        log.usersBanned++;
        console.log("Auto-banned:", user.fullName, "score:", score);
      }
    }

    // ── 2. RECHARGE REQUESTS: process all pending ──────────────
    const pendingRecharges = await db.collection("rechargeRequests")
      .where("status", "==", "pending").get();

    for (const d of pendingRecharges.docs) {
      const req = { id: d.id, ...d.data() };
      try {
        const img = await analyzeReceiptImage(req.receiptImage, req.coinsRequested || req.amount);
        const rateOk = Math.abs((req.amount / COIN_RATE_DT) - (req.coinsRequested || req.amount)) <= 1;
        const imgOk  = img && img.isValidReceipt && img.isCorrectRecipient &&
                       img.isCorrectAmount && img.isCompleted && img.looksAuthentic;
        const conf   = img?.confidence || 0;

        if (imgOk && conf >= AUTOPILOT_THRESHOLD && rateOk) {
          // AUTO-APPROVE
          await db.collection("rechargeRequests").doc(req.id).update({
            status: "approved", processedBy: "AI-Autopilot-Cron", processedAt: now,
          });
          await db.collection("users").doc(req.userId).update({
            coins: admin.firestore.FieldValue.increment(req.coinsRequested || req.amount),
          });
          log.rechargesProcessed++;
          console.log("Auto-approved recharge:", req.id, "for", req.userName);
        } else if (img && !imgOk && conf >= AUTOPILOT_THRESHOLD) {
          // AUTO-REJECT (image clearly failed)
          await db.collection("rechargeRequests").doc(req.id).update({
            status: "rejected", processedBy: "AI-Autopilot-Cron",
            rejectionReason: img?.reason || "Receipt verification failed", processedAt: now,
          });
          log.rechargesProcessed++;
          console.log("Auto-rejected recharge:", req.id);
        } else {
          // NOT CONFIDENT — alert admin
          await writeAlert(db, "recharge",
            `Recharge: ${req.userName} — ${req.coinsRequested || req.amount} coins`,
            img ? `Image check: ${img.reason}` : "Could not read receipt image",
            req.id
          );
          log.alerts++;
        }
      } catch (e) {
        console.error("Recharge processing error:", req.id, e.message);
        await writeAlert(db, "recharge", `Error processing recharge ${req.id}`, e.message, req.id);
        log.alerts++;
      }
    }

    // ── 3. REFUND REQUESTS: process all pending ────────────────
    const pendingRefunds = await db.collection("refundRequests")
      .where("status", "==", "pending").get();

    for (const d of pendingRefunds.docs) {
      const req = { id: d.id, ...d.data() };
      try {
        // Fetch booking to check if provider cancelled
        let booking = null;
        if (req.bookingId) {
          const bDoc = await db.collection("bookings").doc(req.bookingId).get();
          if (bDoc.exists) booking = bDoc.data();
        }
        // Count prior refunds by this user
        const priorSnap = await db.collection("refundRequests")
          .where("userId", "==", req.userId).get();
        const priorCount = priorSnap.size;

        const providerCancelled = booking?.status === "cancelled_by_pro";
        const isAbuser = priorCount >= 5;

        if (providerCancelled) {
          await db.collection("refundRequests").doc(req.id).update({
            status: "approved", processedBy: "AI-Autopilot-Cron", processedAt: now,
          });
          await db.collection("users").doc(req.userId).update({
            coins: admin.firestore.FieldValue.increment(1),
          });
          log.refundsProcessed++;
          console.log("Auto-approved refund:", req.id, "(provider cancelled)");
        } else if (isAbuser) {
          await db.collection("refundRequests").doc(req.id).update({
            status: "rejected", processedBy: "AI-Autopilot-Cron",
            rejectionReason: `User has ${priorCount} refund requests — abuse pattern`, processedAt: now,
          });
          log.refundsProcessed++;
          console.log("Auto-rejected refund:", req.id, "(abuse pattern)");
        } else {
          await writeAlert(db, "refund",
            `Refund: ${req.userName} — booking ${req.bookingId || "?"}`,
            `${req.reason || "No reason"} (${priorCount} prior refunds, booking: ${booking?.status || "unknown"})`,
            req.id
          );
          log.alerts++;
        }
      } catch (e) {
        console.error("Refund processing error:", req.id, e.message);
        await writeAlert(db, "refund", `Error processing refund ${req.id}`, e.message, req.id);
        log.alerts++;
      }
    }

    console.log("=== CRON DONE ===", JSON.stringify(log));
    return res.status(200).json({ success: true, ...log, timestamp: now });

  } catch (err) {
    console.error("CRON FATAL:", err.message);
    return res.status(500).json({ error: err.message });
  }
};
