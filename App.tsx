import 'react-native-gesture-handler';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, StatusBar, ActivityIndicator, AppState } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { auth, db } from './src/config/firebase';
import { doc, updateDoc, serverTimestamp, collection, query, where, onSnapshot } from 'firebase/firestore';
import messaging from '@react-native-firebase/messaging';
import notificationService from './src/services/notificationService';
import { AppProvider } from './src/context/AppContext';

import AuthScreen from './screens/AuthScreen';
import HomeScreen from './screens/HomeScreen';
import ProfileDetailScreen from './screens/ProfileDetailScreen';
import BookingScreen from './screens/BookingScreen';
import ProfileScreen from './screens/ProfileScreen';
import ManageServiceScreen from './screens/ManageServiceScreen';
import MapScreen from './screens/MapScreen';
import ChatListScreen from './screens/ChatListScreen';
import ChatScreen from './screens/ChatScreen';
import PaymentScreen from './screens/PaymentScreen';
import ClientBookingsScreen from './screens/ClientBookingsScreen';
import PaymentHistoryScreen from './screens/PaymentHistoryScreen';

const Stack = createStackNavigator();

const SplashScreen = () => (
  <View style={styles.splashContainer}>
    <StatusBar backgroundColor="#2563eb" barStyle="light-content" />
    <View style={styles.splashContent}>
      <Text style={styles.splashLogo}>Snay3i</Text>
      <ActivityIndicator size="large" color="#ffffff" style={{ marginTop: 20 }} />
    </View>
  </View>
);

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<any>(null);

  // 1. Handle user authentication state
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setUser(user);
      if (initializing) setInitializing(false);
    });
    return unsubscribe;
  }, []);

  // 2. Handle Online/Offline Presence & Notifications
  useEffect(() => {
    if (!user) {
      notificationService.stopReconnectListener();
      return;
    }
    // Start reconnect listener to notify about missed messages when internet returns
    notificationService.setupReconnectListener(db, user);

    // Presence Logic
    const updateUserStatus = async (status: boolean) => {
      try {
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, {
          online: status,
          lastSeen: serverTimestamp(),
        });
      } catch (err) {
        console.log("Error updating status:", err);
      }
    };

    updateUserStatus(true);
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      const isActive = nextAppState === 'active';
      updateUserStatus(isActive);
    });

    // Setup Firebase Cloud Messaging for Push Notifications (Background & Killed States)
    notificationService.requestPermission();
    notificationService.createChannel();
    notificationService.setupFCM(db, user);

    // Foreground Notifications Logic — supports data-only messages
    const unsubscribeForegroundFCM = messaging().onMessage(async remoteMessage => {
      const data = remoteMessage.data || {};
      const title = data.title || remoteMessage.notification?.title;
      const body = data.body || remoteMessage.notification?.body;

      if (!title) return;

      // Skip notification if the user is actively viewing this chat
      if (data.chatId && data.chatId === notificationService.currentActiveChatId) {
        return;
      }

      notificationService.displayNotification(title, body, data);
    });

    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid)
    );

    const unsubNotif = onSnapshot(q, (snapshot) => {
      // Only process notifications here if app is ACTIVE
      if (AppState.currentState !== 'active') return;

      snapshot.docChanges().forEach((change) => {
        if (change.type === 'modified') {
          const chatData = change.doc.data();
          const chatId = change.doc.id;

          // Skip notification if the user is actively viewing this specific chat
          if (notificationService.currentActiveChatId === chatId) return;

          if (chatData.lastSenderId && chatData.lastSenderId !== user.uid && chatData.lastMessage) {
            const otherUid = Object.keys(chatData.participantNames || {}).find(uid => uid !== user.uid);
            if (otherUid) {
              const senderName = chatData.participantNames[otherUid] || 'New Message';
              notificationService.displayNotification(senderName, chatData.lastMessage, { chatId: chatId });
            }
          }
        }
      });
    });

    return () => {
      subscription.remove();
      updateUserStatus(false);
      unsubNotif();
      unsubscribeForegroundFCM();
    };
  }, [user]);

  if (initializing) return <SplashScreen />;

  return (
    <SafeAreaProvider>
      <AppProvider>
        <NavigationContainer>
          <Stack.Navigator 
            initialRouteName={user ? "Home" : "Auth"} 
            screenOptions={{ headerShown: false }}
          >
            {!user ? (
              <Stack.Screen name="Auth" component={AuthScreen} />
            ) : (
              <>
                <Stack.Screen name="Home" component={HomeScreen} />
                <Stack.Screen name="ProfileDetail" component={ProfileDetailScreen} />
                <Stack.Screen name="Booking" component={BookingScreen} />
                <Stack.Screen name="UserProfile" component={ProfileScreen} />
                <Stack.Screen name="ManageService" component={ManageServiceScreen} />
                <Stack.Screen name="Map" component={MapScreen} />
                <Stack.Screen name="ChatList" component={ChatListScreen} />
                <Stack.Screen name="Chat" component={ChatScreen} />
                <Stack.Screen name="Payment" component={PaymentScreen} />
                <Stack.Screen name="ClientBookings" component={ClientBookingsScreen} />
                <Stack.Screen name="PaymentHistory" component={PaymentHistoryScreen} />
              </>
            )}
          </Stack.Navigator>
        </NavigationContainer>
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashContainer: { flex: 1, backgroundColor: '#2563eb', justifyContent: 'center', alignItems: 'center' },
  splashContent: { alignItems: 'center' },
  splashLogo: { fontSize: 48, fontWeight: 'bold', color: '#ffffff', letterSpacing: 2 },
});