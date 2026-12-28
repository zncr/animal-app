import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { features } from './catalogue';
import { PLUGIN, request } from './site';
import { createStore } from './store';
import { following, settings } from './user';
import type { Settings } from './user';

const pushToken = createStore<{ token: string | null }>({ token: null }, 'push-token');

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

async function register(token: string, mode: Settings['alerts']): Promise<void> {
  const res = await request(`${PLUGIN}/devices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, mode, speakers: mode === 'following' ? following.get() : [] }),
  });
  if (!res.ok) throw new Error(`Alerts ${res.status}`);
}

export type AlertResult = 'ok' | 'denied' | 'unavailable' | 'failed';

export async function setAlerts(mode: Settings['alerts']): Promise<AlertResult> {
  try {
    let { token } = pushToken.get();
    if (mode !== 'off') {
      const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
      if (!Device.isDevice || !projectId) return 'unavailable';
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('lectures', {
          name: 'New lectures',
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }
      const { granted } = await Notifications.requestPermissionsAsync();
      if (!granted) return 'denied';
      token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      pushToken.set({ token });
    }
    if (token) await register(token, mode);
    settings.set((s) => ({ ...s, alerts: mode }));
    return 'ok';
  } catch (e) {
    console.warn('Alerts could not be changed', e);
    return 'failed';
  }
}

/** Keeps the website's copy of followed speakers current, and opens tapped alerts. */
export function useAlerts(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = following.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const { token } = pushToken.get();
        if (token && features.get().alerts && settings.get().alerts === 'following')
          register(token, 'following').catch((e) => console.warn(e));
      }, 1500);
    });
    if (Platform.OS === 'web') return stop;

    const open = (r: Notifications.NotificationResponse | null) => {
      const id = Number(r?.notification.request.content.data?.lecture);
      if (id) router.push({ pathname: '/lecture/[id]', params: { id } });
    };
    open(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      stop();
      sub.remove();
    };
  }, []);
}
