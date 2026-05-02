import 'react-native-worklets';
import 'react-native-reanimated';
import 'react-native-gesture-handler';
import { enableScreens } from 'react-native-screens';
enableScreens(true);

import { GestureHandlerRootView } from 'react-native-gesture-handler';
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, StatusBar, ActivityIndicator, AppState, Dimensions } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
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

// Global navigation ref — used to reset navigation on logout without needing
// to pass the ref through props. This is the official React Navigation pattern
// for handling auth state changes outside of component tree.
export const navigationRef = createNavigationContainerRef<any>();

function SwipeHub() {
  return (
    <Tab.Navigator
      initialRouteName="Home"
      tabBarPosition="bottom"
      tabBar={props => <BottomTabs {...props} />}
      screenOptions={{
        // Swipe between the 4 main tabs is enabled here
        swipeEnabled: true,
        // Disable animation to avoid jitter when combined with the Stack navigator
        animationEnabled: false,
        lazy: true,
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

// Base Stack options — gesture (swipe-back) is OFF by default.
// Sub-screens like ProfileDetail, Booking, Chat, etc. can override
// gestureEnabled: true if a swipe-back UX is desired there.
const SCREEN_OPTIONS: StackNavigationOptions = {
  headerShown: false,
  // ──────────────────────────────────────────────────────────────────────
  // Bug-fix #1 & #2: Disable Stack-level gesture entirely.
  // The Material Top Tab navigator handles left/right swipe between the
  // 4 main screens. Having gestureEnabled: true on the Stack as well
  // caused the two gesture systems to fight each other → strange moves.
  // Sub-screens (Chat, Booking …) don't need swipe-back to home either.
  // ──────────────────────────────────────────────────────────────────────
  gestureEnabled: false,
  cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
  animationEnabled: true,
  detachPreviousScreen: false,
};

export default function App() {
  const [initializing, setInitializing] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  // Track if we've done the first navigation reset after init
  const hasNavigated = useRef(false);

  // ──────────────────────────────────────────────────────────────────────────
  // Bug-fix #3: Navigate to the correct screen when auth state changes.
  // Uses setTimeout to ensure React has finished the current render cycle
  // before resetting the navigator. Includes retry logic for robustness.
  // ──────────────────────────────────────────────────────────────────────────
  const safeNavigationReset = (routeName: string) => {
    const attemptReset = (retriesLeft: number) => {
      try {
        if (navigationRef.isReady()) {
          navigationRef.reset({ index: 0, routes: [{ name: routeName }] });
        } else if (retriesLeft > 0) {
          setTimeout(() => attemptReset(retriesLeft - 1), 300);
        }
      } catch (e) {
        console.log('Navigation reset error:', e);
        if (retriesLeft > 0) {
          setTimeout(() => attemptReset(retriesLeft - 1), 300);
        }
      }
    };
    // Defer to let React finish rendering
    setTimeout(() => attemptReset(5), 100);
  };

  // 1. Handle user authentication state + ban check on startup
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (u) => {
      if (u) {
        // Check ban BEFORE showing the app
        try {
          const snap = await getDoc(doc(db, 'users', u.uid));
          const isDocBanned = snap.exists() && snap.data()?.isBanned === true;
          
          const { collection, query, where, getDocs } = await import('firebase/firestore');
          const blQuery = query(collection(db, 'blacklist'), where('email', '==', u.email?.toLowerCase().trim() || ''));
          const blSnap = await getDocs(blQuery);
          const isBlacklisted = !blSnap.empty;

          if (isDocBanned || isBlacklisted) {
            await auth.signOut();
            setUser(null);
            setEmailVerified(false);
            hasNavigated.current = false;
            if (initializing) setInitializing(false);
            safeNavigationReset('Auth');
            return;
          }
        } catch (e: any) {
          console.log('Ban startup check error:', e.message);
        }
        setUser(u);
        setEmailVerified(u?.emailVerified ?? false);
        // Navigate to correct screen on login
        if (u.emailVerified) {
          if (!hasNavigated.current) {
            hasNavigated.current = true;
            safeNavigationReset('SwipeHub');
          }
        } else {
          safeNavigationReset('EmailVerification');
        }
      } else {
        // User signed out — navigate to Auth
        setUser(null);
        setEmailVerified(false);
        hasNavigated.current = false;
        safeNavigationReset('Auth');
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
        {/* Pass navigationRef so the container exposes imperative methods */}
        <NavigationContainer ref={navigationRef}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <Stack.Navigator
              // initialRouteName computed once on mount from current auth state
              initialRouteName={user ? (emailVerified ? 'SwipeHub' : 'EmailVerification') : 'Auth'}
              screenOptions={SCREEN_OPTIONS}
            >
              {/* ──────────────────────────────────────────────────────────────
                  ALL screens are always registered in the navigator.
                  Auth state changes are handled via navigationRef.reset() above
                  so the app never crashes when the stack transitions from
                  authenticated → unauthenticated screens.
                  ────────────────────────────────────────────────────────────── */}

              {/* — Auth flow — */}
              <Stack.Screen name="Auth"              component={AuthScreen} />
              <Stack.Screen name="EmailVerification" component={EmailVerificationScreen} />

              {/* — Main app — */}
              {/* SwipeHub disables stack-level gesture; swipe is handled by the
                  inner Material Top Tab navigator for the 4 main screens only. */}
              <Stack.Screen
                name="SwipeHub"
                component={SwipeHub}
                options={{ gestureEnabled: false, animationEnabled: false }}
              />
              <Stack.Screen name="ProfileDetail"  component={ProfileDetailScreen} />
              <Stack.Screen name="Booking"        component={BookingScreen} />
              <Stack.Screen name="ClientBookings" component={ClientBookingsScreen} />
              <Stack.Screen name="Map"            component={MapScreen} />
              <Stack.Screen name="Chat"           component={ChatScreen} />
              <Stack.Screen name="Recharge"       component={RechargeScreen} />
              <Stack.Screen name="Refund"         component={RefundScreen} />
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