import { useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Lecture } from '@/data/types';
import { useLibrary } from '@/lib/catalogue';
import { downloads } from '@/lib/downloads';
import { useStore } from '@/lib/store';

import { LectureRow } from './LectureRow';
import { Chip, ChipRow, Empty } from './ui';

/** Lecture list with year filters, plus an audio filter once anything can be listened to. */
export function LectureList({ lectures, header, hideSpeaker, keepOrder }: {
  lectures: Lecture[];
  header?: ReactElement;
  hideSpeaker?: boolean;
  keepOrder?: boolean;
}) {
  const lib = useLibrary();
  const files = useStore(downloads);
  const { bottom } = useSafeAreaInsets();
  const [year, setYear] = useState<number | null>(null);
  const [listen, setListen] = useState(false);

  const years = useMemo(() => {
    const ids = new Set(lectures.flatMap((l) => l.yr));
    return lib.catalogue.terms.yr.filter((t) => ids.has(t.id)).sort((a, b) => b.name.localeCompare(a.name));
  }, [lectures, lib]);
  const hasAudio = (l: Lecture) => l.talks.some((t) => t.audio || files[t.id]);
  const anyAudio = lectures.some(hasAudio);
  const shown = lectures.filter((l) => (year === null || l.yr.includes(year)) && (!listen || hasAudio(l)));

  return (
    <FlatList
      data={shown}
      keyExtractor={(l) => String(l.id)}
      renderItem={({ item }) => <LectureRow lecture={item} hideSpeaker={hideSpeaker} />}
      initialNumToRender={12}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: bottom + 24 }}
      ListHeaderComponent={
        <View>
          {header}
          {!keepOrder && (years.length > 1 || anyAudio) ? (
            <View style={{ marginVertical: 8 }}>
              <ChipRow>
                {anyAudio ? <Chip label="Audio" on={listen} onPress={() => setListen(!listen)} /> : null}
                <Chip label="All years" on={year === null} onPress={() => setYear(null)} />
                {years.map((y) => <Chip key={y.id} label={y.name} on={year === y.id} onPress={() => setYear(y.id)} />)}
              </ChipRow>
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={<Empty title="No lectures here" body="Try another year, or clear the audio filter." />}
    />
  );
}
