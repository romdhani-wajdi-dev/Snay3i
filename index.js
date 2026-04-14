import { AppRegistry } from 'react-native';
import notifee, { EventType } from '@notifee/react-native';
import App from './App';
import { name as appName } from './app.json';
import { auth, db } from './src/config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import notificationService from './src/services/notificationService';

notifee.onBackgroundEvent(async ({ type, detail }) => {
  const { notification, pressAction } = detail;

  // Check if the user pressed the "Mark as read" action
  if (type === EventType.ACTION_PRESS && pressAction.id === 'mark-as-read') {
    // Handle action here
    await notifee.cancelNotification(notification.id);
  }
});

import messaging from '@react-native-firebase/messaging';

messaging().setBackgroundMessageHandler(async remoteMessage => {
  console.log('Message handled in the background!', remoteMessage);
  
  // If the push has a "notification" payload, Android/iOS automatically displays it
  // in the background. Skip manual display to prevent duplicate notifications.
  if (remoteMessage.notification) {
    return;
  }
  
  // Data-only messages: title and body are in remoteMessage.data
  const data = remoteMessage.data || {};
  const title = data.title || 'Snay3i';
  const body = data.body || remoteMessage.notification?.body || 'New notification';
  
  await notificationService.displayNotification(title, body, data);
});

AppRegistry.registerComponent(appName, () => App);
