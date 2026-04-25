import 'react-native-worklets';
import 'react-native-reanimated';
import 'react-native-gesture-handler';
import { enableScreens } from 'react-native-screens';
enableScreens(true);

import { GestureHandlerRootView } from 'react-native-gesture-handler';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, StatusBar, ActivityIndicator, AppState, InteractionManager, Dimensions, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator, CardStyleInterpolators, StackNavigationOptions } from '@react-navigation/stack';
import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { auth, db } from './src/config/firebase';
import { doc, updateDoc, serverTimestamp, onSnapshot, getDoc } from 'firebase/firestore';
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
import ClientBookingsScreen from './screens/ClientBookingsScreen';
import EmailVerificationScreen from './screens/EmailVerificationScreen';
import RechargeScreen from './screens/RechargeScreen';
import RefundScreen from './screens/RefundScreen';
import BottomTabs from './src/components/BottomTabs';

const Stack = createStackNavigator();
const Tab = createMaterialTopTabNavigator();

const { width } = Dimensions.get('window');

function SwipeHub() {
  return (
    <Tab.Navigator
      initialRouteName="Home"
      tabBarPosition="bottom"
      tabBar={props => <BottomTabs {...props} />}
      screenOptions={{
        swipeEnabled: true,
        animationEnabled: true,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="ManageService" component={ManageServiceScreen} />
      <Tab.Screen name="ChatList" component={ChatListScreen} />
      <Tab.Screen name="UserProfile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}



const SplashScreen = () => (
  <View style={styles.splashContainer}>
    <StatusBar backgroundColor="#2563eb" barStyle="light-content" />
    <View style={styles.splashContent}>
      <Text style={styles.splashLogo}>Snay3i</Text>
      <ActivityIndicator size="large" color="#ffffff" style={{ marginTop: 20 }} />
    </View>
  </View>
);

const SPRING_CONFIG = {
  animation: 'spring' as const,
  config: {
    stiffness: 1000,
    damping: 500,
    mass: 3,
    overshootClamping: true,
    restDisplacementThreshold: 0.01,
    restSpeedThreshold: 0.01,
  },
};

const SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  gestureEnabled: true,
  gestureResponseDistance: width, // Full-screen swipe back!
  cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
  transitionSpec: {
    open: SPRING_CONFIG,
    close: SPRING_CONFIG,
  },
  detachPreviousScreen: true,
};

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [emailVerified, setEmailVerified] = useState(false);

  // 1. Handle user authentication state + ban check on startup
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (u) => {
      if (u) {
        // Check ban BEFORE showing the app
        try {
          // Check 'isBanned' on user doc
          const snap = await getDoc(doc(db, 'users', u.uid));
          const isDocBanned = snap.exists() && snap.data()?.isBanned === true;
          
          // Check 'blacklist' collection by email
          const { collection, query, where, getDocs } = await import('firebase/firestore');
          const blQuery = query(collection(db, 'blacklist'), where('email', '==', u.email?.toLowerCase().trim() || ''));
          const blSnap = await getDocs(blQuery);
          const isBlacklisted = !blSnap.empty;

          if (isDocBanned || isBlacklisted) {
            await auth.signOut();
            setUser(null);
            setEmailVerified(false);
            if (initializing) setInitializing(false);
            return;
          }
        } catch (e: any) {
          console.log('Ban startup check error:', e.message);
        }
        setUser(u);
        setEmailVerified(u?.emailVerified ?? false);
      } else {
        setUser(null);
        setEmailVerified(false);
      }
      if (initializing) setInitializing(false);
    });
    return unsubscribe;
  }, []);

  // 2. Poll email verification status every 4s when user is logged in but not verified
  useEffect(() => {
    if (!user || emailVerified) return;
    const interval = setInterval(async () => {
      try {
        await auth.currentUser?.reload();
        const freshUser = auth.currentUser;
        if (freshUser?.emailVerified) {
          setEmailVerified(true);
          clearInterval(interval);
        }
      } catch (_) {}
    }, 4000);
    return () => clearInterval(interval);
  }, [user, emailVerified]);

  // Ban Check — real-time listener while the app is open
  useEffect(() => {
    if (!user) return;
    
    // Listen to 'isBanned' field on user document
    const userRef = doc(db, 'users', user.uid);
    const unsubBan = onSnapshot(userRef, async (snap: any) => {
      if (snap.exists() && snap.data()?.isBanned === true) {
        try { await auth.signOut(); } catch (err) {}
      }
    }, (err) => console.log('Ban check error:', err.message));

    // Listen to 'blacklist' collection
    const { collection, query, where } = require('firebase/firestore');
    const blQuery = query(collection(db, 'blacklist'), where('email', '==', user.email?.toLowerCase().trim() || ''));
    const unsubBl = onSnapshot(blQuery, async (snap: any) => {
      if (!snap.empty) {
        try { await auth.signOut(); } catch (err) {}
      }
    }, (err) => console.log('Blacklist check error:', err.message));

    return () => {
      unsubBan();
      unsubBl();
    };
  }, [user]);

  // 2. Handle Online/Offline Presence & Notifications
  useEffect(() => {
    if (!user) {
      notificationService.stopReconnectListener();
      return;
    }

    notificationService.setupReconnectListener(db, user);

    const updateUserStatus = async (status: boolean) => {
      try {
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, { online: status, lastSeen: serverTimestamp() });
      } catch (err) {
        console.log('Error updating status:', err);
      }
    };

    updateUserStatus(true);

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      updateUserStatus(nextAppState === 'active');
    });

    // Setup FCM push notifications
    notificationService.requestPermission();
    notificationService.createChannel();
    notificationService.setupFCM(db, user);

    // Foreground FCM listener — Firestore onSnapshot removed to prevent duplicates
    const unsubscribeForegroundFCM = messaging().onMessage(async (remoteMessage) => {
      const data = remoteMessage.data || {};
      const title = data.title || remoteMessage.notification?.title;
      const body  = data.body  || remoteMessage.notification?.body;

      if (!title) return;

      // Skip if user is actively viewing this chat
      if (data.chatId && data.chatId === notificationService.currentActiveChatId) return;

      notificationService.displayNotification(title, body, data);
    });

    return () => {
      subscription.remove();
      updateUserStatus(false);
      unsubscribeForegroundFCM();
    };
  }, [user]);

  if (initializing) return <SplashScreen />;

  return (
    <SafeAreaProvider>
      <AppProvider>
        <NavigationContainer>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <Stack.Navigator
              initialRouteName={user ? (emailVerified ? 'SwipeHub' : 'EmailVerification') : 'Auth'}
              screenOptions={SCREEN_OPTIONS}
            >
              {!user ? (
                <>
                  <Stack.Screen name="Auth" component={AuthScreen} />
                </>
              ) : !emailVerified ? (
                <>
                  <Stack.Screen name="EmailVerification" component={EmailVerificationScreen} />
                </>
              ) : (
                <>
                  <Stack.Screen name="SwipeHub"       component={SwipeHub} />
                  <Stack.Screen name="ProfileDetail"  component={ProfileDetailScreen} />
                  <Stack.Screen name="Booking"        component={BookingScreen} />
                  <Stack.Screen name="ClientBookings" component={ClientBookingsScreen} />
                  <Stack.Screen name="Map"            component={MapScreen} />
                  <Stack.Screen name="Chat"           component={ChatScreen} />
                  <Stack.Screen name="Recharge"       component={RechargeScreen} />
                  <Stack.Screen name="Refund"         component={RefundScreen} />
                </>
              )}
            </Stack.Navigator>
          </GestureHandlerRootView>
        </NavigationContainer>
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashContainer: { flex: 1, backgroundColor: '#2563eb', justifyContent: 'center', alignItems: 'center' },
  splashContent:   { alignItems: 'center' },
  splashLogo:      { fontSize: 48, fontWeight: 'bold', color: '#ffffff', letterSpacing: 2 },
});