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
  console.log('Background message received:', remoteMessage);
  
  const data = remoteMessage.data || {};
  const title = data.title || 'Snay3i';
  const body = data.body || 'New notification';
  
  // Ensure channel exists (it might not if app was killed)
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
});

AppRegistry.registerComponent(appName, () => App);
