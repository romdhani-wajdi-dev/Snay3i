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
  console.log('Background message received:', JSON.stringify(remoteMessage.data));

  try {
    const data = remoteMessage.data || {};
    // Data-only messages carry title/body inside `data` field
    const title = data.title || remoteMessage.notification?.title || 'Snay3i';
    const body = data.body || remoteMessage.notification?.body || 'New notification';

    // Always ensure channel exists (must be recreated if app was killed by OS)
    await notifee.createChannel({
      id: 'default',
      name: 'Default Channel',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    });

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
    console.log('Background notification displayed:', title);
  } catch (err) {
    console.error('Error displaying background notification:', err);
  }
});

AppRegistry.registerComponent(appName, () => App);
