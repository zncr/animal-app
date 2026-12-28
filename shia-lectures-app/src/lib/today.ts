import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { toHijri } from '@/data/hijri';
import type { HijriDate } from '@/data/hijri';

import { useStore } from './store';
import { settings } from './user';

/** Today's Islamic date, refreshed when the app comes back on a new day. */
export function useToday(): HijriDate {
  const { hijriOffset } = useStore(settings);
  const [day, setDay] = useState(() => new Date().toDateString());
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => setDay(new Date().toDateString()));
    return () => sub.remove();
  }, []);
  return toHijri(new Date(day), hijriOffset);
}
