const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();

exports.sendChatNotification = functions.firestore
  .document("chats/{chatId}/messages/{messageId}")
  .onCreate(async (snap, context) => {
    const message = snap.data();
    
    // We only send notification if the message was added
    if (!message || !message.senderId) return;

    // Get the chat document to find the other participant
    const { chatId } = context.params;
    const chatDoc = await admin.firestore().collection("chats").doc(chatId).get();
    
    if (!chatDoc.exists) return;
    
    const chatData = chatDoc.data();
    const participants = chatData.participants || [];
    
    // The recipient is the participant who is NOT the sender
    const recipientId = participants.find(id => id !== message.senderId);
    if (!recipientId) return;

    // Fetch the recipient's FCM token from their user profile
    const userDoc = await admin.firestore().collection("users").doc(recipientId).get();
    if (!userDoc.exists) return;
    
    const userData = userDoc.data();
    const fcmToken = userData.fcmToken;
    
    if (!fcmToken) {
      console.log(`No FCM token found for user ${recipientId}.`);
      return;
    }

    // Fetch the sender's details to populate the notification title
    const senderDoc = await admin.firestore().collection("users").doc(message.senderId).get();
    const senderName = senderDoc.exists ? (senderDoc.data().fullName || "Someone") : "Someone";

    // Set up the push notification payload
    const payload = {
      notification: {
        title: senderName,
        body: message.text || "Sent an image/attachment",
      },
      data: {
        chatId: chatId,
        recipientId: recipientId
      },
      token: fcmToken
    };

    try {
      // Send the FCM message
      await admin.messaging().send(payload);
      console.log(`Successfully sent message to ${recipientId}`);
    } catch (error) {
      console.error("Error sending FCM message:", error);
    }
  });
