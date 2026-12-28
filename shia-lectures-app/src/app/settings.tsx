import Constants from 'expo-constants';
import { useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@/components/Txt';
import { Chip, Icon, IconButton, SectionTitle, Tap, TopBar } from '@/components/ui';
import { HIJRI_MONTHS } from '@/data/hijri';
import { setAlerts } from '@/lib/alerts';
import { features, refresh, syncState, useLibrary } from '@/lib/catalogue';
import { SITE } from '@/lib/site';
import { useStore } from '@/lib/store';
import { GUTTER, color } from '@/lib/theme';
import { useToday } from '@/lib/today';
import { progress, settings } from '@/lib/user';
import type { Settings } from '@/lib/user';

const MESSAGES = {
  denied: 'Notifications are turned off for this app. You can allow them in your phone’s settings.',
  unavailable: 'Alerts are not set up in this copy of the app yet.',
  failed: 'Alerts could not be changed. Check your connection and try again.',
};

export default function SettingsScreen() {
  const { bottom } = useSafeAreaInsets();
  const { hijriOffset, alerts } = useStore(settings);
  const { alerts: canAlert } = useStore(features);
  const { busy, failed } = useStore(syncState);
  const synced = new Date(useLibrary().catalogue.syncedAt);
  const today = useToday();
  const [message, setMessage] = useState('');

  const change = async (mode: Settings['alerts']) => {
    setMessage('');
    const result = await setAlerts(mode);
    if (result !== 'ok') setMessage(MESSAGES[result]);
  };
  const shift = (by: number) => settings.set((s) => ({ ...s, hijriOffset: Math.max(-2, Math.min(2, s.hijriOffset + by)) }));

  return (
    <View style={{ flex: 1 }}>
      <TopBar />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 32 }}>
        <Txt kind="title" accessibilityRole="header" style={{ paddingHorizontal: GUTTER }}>Settings</Txt>

        {canAlert ? (
          <>
            <SectionTitle title="New lecture alerts" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: GUTTER }}>
              <Chip label="Off" on={alerts === 'off'} onPress={() => void change('off')} />
              <Chip label="Speakers I follow" on={alerts === 'following'} onPress={() => void change('following')} />
              <Chip label="All lectures" on={alerts === 'all'} onPress={() => void change('all')} />
            </View>
            {message ? <Txt kind="small" accessibilityLiveRegion="polite" style={{ paddingHorizontal: GUTTER, marginTop: 10, color: color.danger }}>{message}</Txt> : null}
          </>
        ) : null}

        <SectionTitle title="Islamic date" />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: GUTTER, paddingRight: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt kind="item">{today.day} {HIJRI_MONTHS[today.month - 1]} {today.year}</Txt>
            <Txt kind="small">Move it a day to match your local moon sighting</Txt>
          </View>
          <IconButton icon="remove" label="One day earlier" disabled={hijriOffset <= -2} onPress={() => shift(-1)} />
          <Txt kind="item" style={{ minWidth: 24, textAlign: 'center' }}>{hijriOffset > 0 ? `+${hijriOffset}` : hijriOffset}</Txt>
          <IconButton icon="add" label="One day later" disabled={hijriOffset >= 2} onPress={() => shift(1)} />
        </View>

        <SectionTitle title="Library" />
        <Row
          label={busy ? 'Checking for new lectures…' : 'Check for new lectures'}
          note={failed ? 'The last check did not finish' : `Last checked ${synced.toLocaleString()}`}
          onPress={() => void refresh(true)}
        />
        <Row
          label="Clear listening history"
          onPress={() =>
            Alert.alert('Clear listening history?', 'Your place in every lecture will be forgotten. Saved lectures and downloads stay.', [
              { text: 'Keep', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: () => progress.set({}) },
            ])
          }
        />

        <SectionTitle title="About" />
        {([['Website', '/'], ['Contact', '/contact/'], ['Privacy', '/privacy/'], ['Terms of use', '/terms/']] as const).map(([label, path]) => (
          <Row key={path} label={label} icon="open-outline" onPress={() => void Linking.openURL(SITE + path)} />
        ))}
        <Txt kind="small" style={{ paddingHorizontal: GUTTER, marginTop: 20, color: color.faint }}>Version {Constants.expoConfig?.version}</Txt>
      </ScrollView>
    </View>
  );
}

function Row({ label, note, icon, onPress }: { label: string; note?: string; icon?: 'open-outline'; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: GUTTER, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}>
        <Txt kind="item">{label}</Txt>
        {note ? <Txt kind="small">{note}</Txt> : null}
      </View>
      {icon ? <Icon name={icon} size={17} tint={color.faint} /> : null}
    </Tap>
  );
}
