import notifee, { AndroidImportance, TriggerType } from '@notifee/react-native';
import NetInfo from '@react-native-community/netinfo';
import { collection, query, where, getDocs, doc, setDoc } from 'firebase/firestore';
import messaging from '@react-native-firebase/messaging';

class NotificationService {
  _reconnectUnsubscribe = null;
  _wasOffline = false;
  currentActiveChatId = null;

  setActiveChatId(chatId) {
    this.currentActiveChatId = chatId;
  }

  async requestPermission() {
    await notifee.requestPermission();
    // Request FCM permission for iOS
    const authStatus = await messaging().requestPermission();
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    if (enabled) {
      console.log('Authorization status:', authStatus);
    }
  }

  async createChannel() {
    await notifee.createChannel({
      id: 'default',
      name: 'Default Channel',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    });

    // Channel for the foreground service
    await notifee.createChannel({
      id: 'service',
      name: 'Background Service',
      importance: AndroidImportance.LOW,
    });
  }

  async displayNotification(title, body, data = {}) {
    await notifee.displayNotification({
      title,
      body,
      android: {
        channelId: 'default',
        importance: AndroidImportance.HIGH,
        sound: 'default',
        pressAction: {
          id: 'default',
        },
        smallIcon: 'ic_launcher',
      },
      data,
    });
  }

  // Call this once after user logs in.
  // When internet comes back ON after being OFF,
  // we fetch all unread chats and display notifications.
  setupReconnectListener(db, currentUser) {
    // Clean up any previous listener
    if (this._reconnectUnsubscribe) {
      this._reconnectUnsubscribe();
    }

    this._reconnectUnsubscribe = NetInfo.addEventListener(async (state) => {
      const isNowOnline = state.isConnected && state.isInternetReachable !== false;

      if (this._wasOffline && isNowOnline && currentUser) {
        // Internet just came back — fetch unread messages and notify
        try {
          const q = query(
            collection(db, 'chats'),
            where('participants', 'array-contains', currentUser.uid)
          );
          const snapshot = await getDocs(q);
          snapshot.forEach((doc) => {
            const chat = doc.data();
            const myUnread = chat.unreadCounts?.[currentUser.uid] || 0;
            if (myUnread > 0 && chat.lastSenderId && chat.lastSenderId !== currentUser.uid) {
              const otherUid = Object.keys(chat.participantNames || {}).find(
                (uid) => uid !== currentUser.uid
              );
              const senderName = chat.participantNames?.[otherUid] || 'New Message';
              const body =
                myUnread > 1
                  ? `${myUnread} new messages`
                  : chat.lastMessage || 'New message';
              this.displayNotification(senderName, body, { chatId: doc.id });
            }
          });
        } catch (e) {
          console.log('Reconnect notification error:', e);
        }
      }

      this._wasOffline = !isNowOnline;
    });
  }

  stopReconnectListener() {
    if (this._reconnectUnsubscribe) {
      this._reconnectUnsubscribe();
      this._reconnectUnsubscribe = null;
    }
  }

  async setupFCM(db, currentUser) {
    if (!currentUser) return;
    try {
      // Always register — safe to call multiple times on Android/iOS
      await messaging().registerDeviceForRemoteMessages();

      const token = await messaging().getToken();
      if (!token) {
        console.log('FCM: No token returned — notifications will not work.');
        return;
      }

      console.log('FCM token obtained:', token.slice(0, 20) + '...');

      // Save token to user profile
      const userRef = doc(db, 'users', currentUser.uid);
      await setDoc(userRef, { fcmToken: token }, { merge: true });

      // Refresh token listener
      messaging().onTokenRefresh(async (newToken) => {
        console.log('FCM token refreshed');
        await setDoc(userRef, { fcmToken: newToken }, { merge: true });
      });
    } catch (e) {
      console.log('Error setting up FCM:', e.message || e);
    }
  }
  async sendVercelPush(db, targetUserId, title, body, data = {}) {
    try {
      const { getDoc } = require('firebase/firestore');
      const { auth } = require('../config/firebase');
      const targetUserDoc = await getDoc(doc(db, 'users', targetUserId));
      if (!targetUserDoc.exists()) {
        console.log('sendVercelPush: user doc not found for', targetUserId);
        return;
      }
      const fcmToken = targetUserDoc.data()?.fcmToken;
      if (!fcmToken) {
        console.log('sendVercelPush: no FCM token for user', targetUserId);
        return;
      }

      // ── Security: Attach Firebase ID Token for server-side verification ──
      let idToken = '';
      try {
        if (auth.currentUser) {
          idToken = await auth.currentUser.getIdToken();
        }
      } catch (tokenErr) {
        console.log('sendVercelPush: could not get ID token', tokenErr.message);
      }

      const headers = { 'Content-Type': 'application/json' };
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }

      const resp = await fetch('https://snay3i-admin-panel.vercel.app/api/sendPush', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fcmToken,
          title: String(title || '').substring(0, 200),
          body: String(body || '').substring(0, 500),
          data,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        console.log('sendVercelPush: Vercel returned', resp.status, errText);
      } else {
        const result = await resp.json();
        console.log('sendVercelPush: success', result.messageId);
      }
    } catch (error) {
      console.log('sendVercelPush: network error', error.message);
    }
  }

  async scheduleBookingReminder(booking, title, body) {
    try {
      if (!booking.date || !booking.slot) return;

      // Parse booking date and time. Assuming slot is like '14:00'
      const datetimeString = `${booking.date}T${booking.slot.length === 5 ? booking.slot : booking.slot + ':00'}:00`;
      const bookingTime = new Date(datetimeString).getTime();
      const now = Date.now();

      let triggerTime = bookingTime - (24 * 60 * 60 * 1000); // 24 hours before

      if (triggerTime <= now) {
        triggerTime = bookingTime - (60 * 60 * 1000); // 1 hour before
      }

      if (triggerTime <= now) {
        console.log("Booking is too soon to schedule a reminder.");
        return;
      }

      const trigger = {
        type: TriggerType.TIMESTAMP,
        timestamp: triggerTime,
      };

      await notifee.createTriggerNotification(
        {
          title: title,
          body: body,
          android: {
            channelId: 'default',
            importance: AndroidImportance.HIGH,
          },
        },
        trigger
      );
      console.log("Successfully scheduled reminder for", new Date(triggerTime).toString());
    } catch (e) {
      console.log('Error scheduling trigger notification:', e);
    }
  }
}

export default new NotificationService();
