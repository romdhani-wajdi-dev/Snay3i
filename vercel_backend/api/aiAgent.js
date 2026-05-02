const admin = require("firebase-admin");

if (!admin.apps.length) {
  try {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  } catch (e) {
    console.error("Firebase Admin init error:", e.message);
  }
}

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const AUTOPILOT_THRESHOLD = 90; // % confidence needed to act automatically
const OWNER_PHONE = "51764156";  // Your D17/Flouci number
const COIN_RATE_DT = 1;          // 1 coin = 1 DT

// ── Write admin alert when AI is unsure ────────────────────────
async function writeAdminAlert(db, type, subject, reason, docId) {
  try {
    await db.collection("adminAlerts").add({
      type, subject, reason,
      docId: docId || null,
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (e) {
    console.error("writeAdminAlert error:", e.message);
  }
}

// ── Call Gemini text-only ──────────────────────────────────────
async function callGemini(prompt) {
  if (!GEMINI_API_KEY) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 512 },
      }),
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    return null;
  } catch (e) {
    console.error("Gemini text error:", e.message);
    return null;
  }
}

// ── Call Gemini Vision — analyze receipt image ─────────────────
async function analyzeReceiptImage(imageUrl, coinsRequested) {
  if (!GEMINI_API_KEY || !imageUrl) return null;
  try {
    let base64, mimeType;

    // ── Handle base64 data URIs (stored directly in Firestore) ──
    // e.g. "data:image/jpeg;base64,/9j/4AAQ..."
    if (imageUrl.startsWith("data:")) {
      const commaIdx = imageUrl.indexOf(",");
      if (commaIdx === -1) {
        console.error("Invalid data URI format");
        return null;
      }
      const meta = imageUrl.substring(5, commaIdx); // e.g. "image/jpeg;base64"
      mimeType = meta.split(";")[0] || "image/jpeg";
      base64 = imageUrl.substring(commaIdx + 1);
      console.log("analyzeReceiptImage: using embedded base64, mimeType:", mimeType, "length:", base64.length);
    } else {
      // ── Regular HTTP URL ────────────────────────────────────
      const imgResp = await fetch(imageUrl);
      if (!imgResp.ok) {
        console.error("Image fetch failed:", imgResp.status);
        return null;
      }
      const buffer = await imgResp.arrayBuffer();
      base64 = Buffer.from(buffer).toString("base64");
      mimeType = imgResp.headers.get("content-type") || "image/jpeg";
    }

    const expectedDT = coinsRequested * COIN_RATE_DT;

    const prompt = `You are verifying a payment receipt for a Tunisian service marketplace app.
The owner's D17/Flouci phone number is: ${OWNER_PHONE}
The user claims to have paid: ${expectedDT} DT for ${coinsRequested} coin(s)
Rate: 1 coin = ${COIN_RATE_DT} DT

Carefully examine this receipt image and answer:
1. Is this a real D17 or Flouci payment screenshot (not fake, not a photo of a screen with edited text)?
2. Does the recipient number match ${OWNER_PHONE}?
3. What is the exact amount shown as transferred (in DT)?
4. Is the payment status shown as completed/successful (not pending, not failed)?
5. Does the amount match or closely match what was claimed (${expectedDT} DT)?

Respond ONLY with this exact JSON (no extra text):
{"isValidReceipt":true,"paymentApp":"D17","recipientNumber":"${OWNER_PHONE}","shownAmountDT":${expectedDT},"isCorrectRecipient":true,"isCorrectAmount":true,"isCompleted":true,"looksAuthentic":true,"confidence":95,"reason":"Brief explanation of what you saw"}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            { inlineData: { mimeType, data: base64 } },
            { text: prompt },
          ],
        }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 256 },
      }),
    });

    if (!resp.ok) {
      const err = await resp.text();
      console.error("Gemini Vision error:", resp.status, err);
      return null;
    }
    const json = await resp.json();
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    return null;
  } catch (e) {
    console.error("analyzeReceiptImage error:", e.message);
    return null;
  }
}

// ── Rule-based fraud score ─────────────────────────────────────
function computeFraudScore(user, recharges) {
  let score = 0;
  const reasons = [];
  const coins = user.coins || 0;
  const approved = recharges.filter((r) => r.status === "approved");
  const totalDeposited = approved.reduce((s, r) => s + (r.coinsRequested || 0), 0);
  const rejected = recharges.filter((r) => r.status === "rejected").length;
  const pending  = recharges.filter((r) => r.status === "pending").length;

  if (coins > totalDeposited + 5 && totalDeposited === 0) {
    score += 40; reasons.push(`Has ${coins} coins but zero approved deposits`);
  } else if (coins > totalDeposited + 10) {
    score += 25; reasons.push(`Has ${coins} coins but only ${totalDeposited} deposited`);
  }
  if (rejected >= 3) { score += 20; reasons.push(`${rejected} rejected recharge attempts`); }
  if (user.hasReceivedProviderBonus && totalDeposited === 0 && coins > 3) {
    score += 15; reasons.push("Has bonus coins, no real deposits");
  }
  if (pending >= 2) { score += 10; reasons.push(`${pending} simultaneous pending recharges`); }

  return { score: Math.min(score, 100), reasons };
}

// ── Auto-execute: approve recharge ─────────────────────────────
async function autoApproveRecharge(db, requestId, userId, coinsRequested) {
  await db.collection("rechargeRequests").doc(requestId).update({
    status: "approved",
    processedBy: "AI-Autopilot",
    processedAt: new Date().toISOString(),
  });
  await db.collection("users").doc(userId).update({
    coins: admin.firestore.FieldValue.increment(coinsRequested),
  });
}

// ── Auto-execute: reject recharge ──────────────────────────────
async function autoRejectRecharge(db, requestId, reason) {
  await db.collection("rechargeRequests").doc(requestId).update({
    status: "rejected",
    processedBy: "AI-Autopilot",
    rejectionReason: reason,
    processedAt: new Date().toISOString(),
  });
}

// ── Auto-execute: approve refund ───────────────────────────────
async function autoApproveRefund(db, requestId, userId) {
  await db.collection("refundRequests").doc(requestId).update({
    status: "approved",
    processedBy: "AI-Autopilot",
    processedAt: new Date().toISOString(),
  });
  await db.collection("users").doc(userId).update({
    coins: admin.firestore.FieldValue.increment(1),
  });
}

// ── Auto-execute: reject refund ────────────────────────────────
async function autoRejectRefund(db, requestId, reason) {
  await db.collection("refundRequests").doc(requestId).update({
    status: "rejected",
    processedBy: "AI-Autopilot",
    rejectionReason: reason,
    processedAt: new Date().toISOString(),
  });
}

// ── Auto-execute: ban user ─────────────────────────────────────
async function autoBanUser(db, userId, email, name, reason) {
  const now = new Date().toISOString();
  await db.collection("users").doc(userId).update({
    isBanned: true, bannedAt: now, banReason: reason,
  });
  await db.collection("blacklist").doc(userId).set({
    uid: userId, email, name, reason,
    bannedBy: "AI-Autopilot", bannedAt: now,
  });
}

// ══════════════════════════════════════════════════════════════
module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "OPTIONS,POST");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const { action, data } = req.body || {};

  try {
    const db = admin.firestore();

    // ── ACTION 1: Analyze + Auto-process a recharge request ─────
    if (action === "analyze_recharge") {
      const { requestId, userId, amount, coinsRequested, userName, receiptImageUrl } = data || {};
      if (!userId || !requestId) return res.status(400).json({ error: "userId and requestId required" });

      // Fetch user history
      const [userDoc, rechargesSnap] = await Promise.all([
        db.collection("users").doc(userId).get(),
        db.collection("rechargeRequests").where("userId", "==", userId).get(),
      ]);
      const user = userDoc.exists ? userDoc.data() : {};
      const recharges = rechargesSnap.docs.map((d) => d.data());
      const approved = recharges.filter((r) => r.status === "approved").length;
      const rejected = recharges.filter((r) => r.status === "rejected").length;
      const pending  = recharges.filter((r) => r.status === "pending").length;

      // ── Step 1: Analyze receipt image with Gemini Vision ──────
      let imageAnalysis = null;
      let imageVerdict = "no_image";

      if (receiptImageUrl) {
        imageAnalysis = await analyzeReceiptImage(receiptImageUrl, coinsRequested);
        if (imageAnalysis) {
          const ok = imageAnalysis.isValidReceipt &&
                     imageAnalysis.isCorrectRecipient &&
                     imageAnalysis.isCorrectAmount &&
                     imageAnalysis.isCompleted &&
                     imageAnalysis.looksAuthentic;
          imageVerdict = ok ? "verified" : "failed";
        } else {
          imageVerdict = "could_not_read";
        }
      }

      // ── Step 2: Text-based AI analysis ────────────────────────
      const prompt = `You are an admin AI for a Tunisian service marketplace called Sna3i.
Analyze this coin recharge request. Respond ONLY with JSON.

User: ${userName || "Unknown"}
Coins requested: ${coinsRequested}
Amount paid (claimed): ${amount} DT
Current coin balance: ${user.coins || 0}
Prior approved recharges: ${approved}
Prior rejected recharges: ${rejected}
Other pending recharges now: ${pending - 1}
Receipt image verdict: ${imageVerdict}
Image analysis: ${imageAnalysis ? JSON.stringify(imageAnalysis) : "not available"}

Rate: 1 coin = ${COIN_RATE_DT} DT. Expected payment: ${coinsRequested * COIN_RATE_DT} DT.

Decision rules:
- APPROVE if: image is "verified" AND amount is correct AND no abuse pattern
- REJECT if: image is "failed" (wrong number, wrong amount, fake, not completed)
- REJECT if: image is "could_not_read" — a real receipt is always readable; unreadable = fake or invalid
- ALERT_ADMIN only if: no image provided at all and user has clean history

Respond ONLY with this JSON:
{"recommendation":"approve","confidence":92,"reason":"Brief explanation","autoAction":true}`;

      let aiResult = await callGemini(prompt);

      // ── HARD RULE: unreadable or failed image = immediate reject ──────────
      // A genuine D17/Flouci receipt is always a clear, readable screenshot.
      // If Gemini cannot parse it, the image is fake, edited, or completely wrong.
      if (imageVerdict === "could_not_read" || imageVerdict === "failed") {
        const rejectReason = imageVerdict === "could_not_read"
          ? "Receipt image could not be read — real payment receipts are always clear. Likely fake or invalid image."
          : `Receipt verification failed: ${imageAnalysis?.reason || "invalid receipt"}`;
        await autoRejectRecharge(db, requestId, rejectReason);
        return res.status(200).json({
          success: true,
          recommendation: "reject",
          confidence: 95,
          reason: rejectReason,
          imageVerdict,
          autoActioned: true,
          hasGemini: !!GEMINI_API_KEY,
          context: { approved, rejected, pending, currentCoins: user.coins || 0 },
        });
      }

      // Fallback rule-based
      if (!aiResult) {
        const rateOk = Math.abs((amount / COIN_RATE_DT) - coinsRequested) <= 1;
        const imagePassed = imageVerdict === "verified";
        const suspicious = rejected >= 3 || pending > 2;

        if (imagePassed && rateOk && !suspicious) {
          aiResult = { recommendation: "approve", confidence: 91, reason: "Receipt verified, amount correct", autoAction: true };
        } else {
          aiResult = { recommendation: "review", confidence: 50, reason: `No image provided and history is unclear`, autoAction: false };
        }
      }

      const confidence = aiResult.confidence || 0;
      const rec = aiResult.recommendation;

      // ── AUTO-PILOT: Act if confidence >= threshold ─────────────
      let autoActioned = false;
      if (confidence >= AUTOPILOT_THRESHOLD) {
        if (rec === "approve") {
          await autoApproveRecharge(db, requestId, userId, coinsRequested);
          autoActioned = true;
        } else if (rec === "reject") {
          await autoRejectRecharge(db, requestId, aiResult.reason);
          autoActioned = true;
        }
      }

      // Send admin alert if AI couldn't decide
      if (!autoActioned) {
        await writeAdminAlert(db, "recharge",
          `Recharge: ${userName} — ${coinsRequested} coins / ${amount} DT (image: ${imageVerdict})`,
          aiResult.reason || "AI confidence too low",
          requestId
        );
      }

      return res.status(200).json({
        success: true,
        ...aiResult,
        imageVerdict,
        imageAnalysis,
        autoActioned,
        hasGemini: !!GEMINI_API_KEY,
        context: { approved, rejected, pending, currentCoins: user.coins || 0 },
      });
    }

    // ── ACTION 2: Analyze + Auto-process a refund request ───────
    if (action === "analyze_refund") {
      const { requestId, userId, reason, bookingId, userName } = data || {};
      if (!userId || !requestId) return res.status(400).json({ error: "userId and requestId required" });

      const [refundsSnap, bookingDoc] = await Promise.all([
        db.collection("refundRequests").where("clientUserId", "==", userId).get(),
        bookingId ? db.collection("bookings").doc(bookingId).get() : Promise.resolve(null),
      ]);
      const allRefunds = refundsSnap.docs.map((d) => d.data());
      const approvedRefunds = allRefunds.filter((r) => r.status === "approved").length;
      const booking = bookingDoc?.exists ? bookingDoc.data() : null;

      const prompt = `You are an admin AI for Sna3i marketplace.
Analyze this refund request. Respond ONLY with JSON.

User: ${userName || "Unknown"}
Refund reason: "${reason || "No reason given"}"
Booking status: ${booking?.status || "unknown"}
Booking date: ${booking?.date || "unknown"}
Prior approved refunds by this user: ${approvedRefunds}
Total refund requests by user: ${allRefunds.length}

Rules:
- APPROVE if booking was cancelled by provider OR service never delivered
- REJECT if reason is vague AND booking was completed AND many prior refunds
- ALERT_ADMIN if unclear — do not guess

Respond ONLY with:
{"recommendation":"approve","confidence":93,"reason":"Brief explanation","autoAction":true}`;

      let aiResult = await callGemini(prompt);

      if (!aiResult) {
        const providerCancelled = booking?.status === "cancelled_by_pro";
        const abuser = allRefunds.length >= 4;
        if (providerCancelled) {
          aiResult = { recommendation: "approve", confidence: 93, reason: "Booking cancelled by provider", autoAction: true };
        } else if (abuser) {
          aiResult = { recommendation: "reject", confidence: 91, reason: `User has ${allRefunds.length} refund requests — abuse pattern`, autoAction: true };
        } else {
          aiResult = { recommendation: "review", confidence: 45, reason: "Not enough evidence to decide automatically", autoAction: false };
        }
      }

      const confidence = aiResult.confidence || 0;
      const rec = aiResult.recommendation;
      let autoActioned = false;

      if (confidence >= AUTOPILOT_THRESHOLD) {
        if (rec === "approve") {
          await autoApproveRefund(db, requestId, userId);
          autoActioned = true;
        } else if (rec === "reject") {
          await autoRejectRefund(db, requestId, aiResult.reason);
          autoActioned = true;
        }
      }

      if (!autoActioned) {
        await writeAdminAlert(db, "refund",
          `Refund: ${userName} — booking ${bookingId || "?"}`,
          aiResult.reason || "AI confidence too low",
          requestId
        );
      }

      return res.status(200).json({
        success: true,
        ...aiResult,
        autoActioned,
        hasGemini: !!GEMINI_API_KEY,
        context: { totalRefunds: allRefunds.length, approvedRefunds, bookingStatus: booking?.status },
      });
    }

    // ── ACTION 3: Fraud scan all users ───────────────────────────
    if (action === "scan_users") {
      const [usersSnap, rechargesSnap] = await Promise.all([
        db.collection("users").get(),
        db.collection("rechargeRequests").get(),
      ]);

      const rechargesByUser = {};
      rechargesSnap.forEach((d) => {
        const r = d.data();
        if (!rechargesByUser[r.userId]) rechargesByUser[r.userId] = [];
        rechargesByUser[r.userId].push(r);
      });

      const flagged = [];
      const autoBanned = [];

      for (const d of usersSnap.docs) {
        const user = { id: d.id, ...d.data() };
        if (!user.coins || user.coins < 2) continue;
        if (user.banned || user.isBanned) continue;
        if (user.aiWhitelisted) continue;

        const userRecharges = rechargesByUser[user.id] || [];
        const { score, reasons } = computeFraudScore(user, userRecharges);
        if (score < 30) continue;

        const risk = score >= 70 ? "HIGH" : score >= 50 ? "MEDIUM" : "LOW";

        // ── AUTO-BAN: HIGH risk users automatically ────────────
        if (risk === "HIGH" && score >= 70) {
          const banReason = `AI Auto-ban: ${reasons.join("; ")}`;
          await autoBanUser(
            db, user.id,
            user.email || "", user.fullName || user.displayName || "Unknown",
            banReason
          );
          autoBanned.push({ userId: user.id, name: user.fullName || "Unknown", score, reasons });
        } else {
          flagged.push({
            userId: user.id,
            name: user.fullName || user.displayName || "Unknown",
            email: user.email || "",
            coins: user.coins || 0,
            fraudScore: score,
            reasons,
            rechargeCount: userRecharges.filter((r) => r.status === "approved").length,
            risk,
          });
        }
      }

      flagged.sort((a, b) => b.fraudScore - a.fraudScore);

      return res.status(200).json({
        success: true,
        flagged,
        autoBanned,
        total: flagged.length,
        totalAutoBanned: autoBanned.length,
        hasGemini: !!GEMINI_API_KEY,
      });
    }

    return res.status(400).json({ error: "Unknown action" });
  } catch (err) {
    console.error("aiAgent error:", err.message);
    return res.status(500).json({ error: err.message });
  }
};
