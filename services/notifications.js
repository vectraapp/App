import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { api } from './api';

// Show notifications while the app is open, too (phones only; the web has no notifications)
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const GREETING_TIME = { hour: 7, minute: 30 };
const GREETINGS = [
  'Good morning. Go crush your day.',
  'Good morning. A little study today goes a long way.',
  'Good morning. Your courses are waiting for you.',
  'Good morning. Let us get this week moving.',
  'Good morning. Make today count.',
];

/** Asks for permission and registers this phone for push messages. */
export async function registerForPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Vectra',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const projectId = process.env.EXPO_PUBLIC_PROJECT_ID;
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.post('/notifications/device', { expo_token: token.data, platform: Platform.OS }).catch(() => {});
  return token.data;
}

/**
 * A "good morning" reminder every weekday (Monday to Friday) at 7:30.
 * It is scheduled on the phone, so it works without the server.
 */
export async function scheduleMorningGreetings(firstName) {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content?.data?.kind === 'greeting')
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );

  const name = firstName ? ` ${firstName}` : '';
  // Weekday numbers: 1 = Sunday ... 7 = Saturday, so 2-6 is Monday to Friday
  for (let weekday = 2; weekday <= 6; weekday++) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Good morning${name}`,
        body: GREETINGS[(weekday - 2) % GREETINGS.length],
        data: { kind: 'greeting' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, ...GREETING_TIME },
    });
  }
}

/** Loads the saved notifications list from the account. */
export async function loadNotifications() {
  const res = await api.get('/notifications');
  return Array.isArray(res?.data) ? res.data : [];
}
