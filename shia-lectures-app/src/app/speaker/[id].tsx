import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Arch } from '@/components/Arch';
import { LectureList } from '@/components/LectureList';
import { MiniPlayer } from '@/components/MiniPlayer';
import { Txt } from '@/components/Txt';
import { Button, Empty, TopBar } from '@/components/ui';
import { useLibrary } from '@/lib/catalogue';
import { plural } from '@/lib/format';
import { useStore } from '@/lib/store';
import { GUTTER, color } from '@/lib/theme';
import { following, toggle } from '@/lib/user';

export default function Speaker() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const lib = useLibrary();
  const speaker = lib.term(id);
  const lectures = lib.withTerm(id);
  const followed = useStore(following).includes(id);
  if (!speaker) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar />
        <Empty title="Speaker not found" body="They may have been removed from the website." />
      </View>
    );
  }
  const talks = lectures.reduce((n, l) => n + l.talks.length, 0);
  return (
    <View style={{ flex: 1 }}>
      <TopBar />
      <LectureList
        lectures={lectures}
        hideSpeaker
        header={
          <LinearGradient colors={[color.bg, color.greenDeep, color.bg]} style={{ alignItems: 'center', paddingHorizontal: GUTTER, paddingBottom: 14 }}>
            <Arch speaker={speaker} width={150} />
            <Txt kind="title" accessibilityRole="header" style={{ textAlign: 'center', marginTop: 14 }}>{speaker.name}</Txt>
            <Txt kind="small" style={{ marginTop: 2 }}>
              {[plural(lectures.length, 'lecture'), talks > lectures.length ? plural(talks, 'talk') : ''].filter(Boolean).join(' · ')}
            </Txt>
            <Button
              label={followed ? 'Following' : 'Follow'}
              icon={followed ? 'checkmark' : 'add'}
              quiet={followed}
              onPress={() => following.set((f) => toggle(f, id))}
              style={{ marginTop: 14, minWidth: 140 }}
            />
          </LinearGradient>
        }
      />
      <MiniPlayer />
    </View>
  );
}
