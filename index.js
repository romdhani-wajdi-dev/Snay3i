import { AppRegistry } from 'react-native';
import notifee, { EventType, AndroidImportance } from '@notifee/react-native';
import App from './App';
import { name as appName } from './app.json';

notifee.onBackgroundEvent(async ({ type, detail }) => {
  const { notification, pressAction } = detail;

  if (type === EventType.ACTION_PRESS && pressAction?.id === 'mark-as-read') {
    await notifee.cancelNotification(notification.id);
  }
});

import messaging from '@react-native-firebase/messaging';

messaging().setBackgroundMessageHandler(async remoteMessage => {
  // FCM now auto-displays the notification when app is background/killed
  // via the `notification` payload in sendPush.js.
  // We do NOT call notifee.displayNotification() here — it would create duplicates.
  // This handler is kept for future data processing (e.g. badge counts, analytics).
  console.log('Background FCM received (displayed by OS):', remoteMessage.data?.type);
});

AppRegistry.registerComponent(appName, () => App);
