import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { LectureList } from '@/components/LectureList';
import { MiniPlayer } from '@/components/MiniPlayer';
import { Txt } from '@/components/Txt';
import { TopBar } from '@/components/ui';
import { OCCASIONS, occasionLectures } from '@/data/calendar';
import { HIJRI_MONTHS } from '@/data/hijri';
import { useLibrary } from '@/lib/catalogue';
import { plural } from '@/lib/format';
import { GUTTER, color } from '@/lib/theme';

export default function List() {
  const { term, occasion, show } = useLocalSearchParams<{ term?: string; occasion?: string; show?: string }>();
  const lib = useLibrary();
  const { title, note, lectures } = useMemo(() => {
    if (term) {
      const t = lib.term(Number(term));
      return { title: t?.name ?? 'Lectures', note: '', lectures: lib.withTerm(Number(term)) };
    }
    const o = occasion === undefined ? undefined : OCCASIONS[Number(occasion)];
    if (o) {
      const day = o.day === 30 ? 'End of' : String(o.day);
      return { title: o.title, note: `${day} ${HIJRI_MONTHS[o.month - 1]}`, lectures: occasionLectures(lib, o) };
    }
    if (show === 'popular') return { title: 'Popular', note: '', lectures: lib.popular };
    return { title: 'Latest', note: '', lectures: lib.lectures };
  }, [lib, term, occasion, show]);

  return (
    <View style={{ flex: 1 }}>
      <TopBar />
      <LectureList
        lectures={lectures}
        keepOrder={show === 'popular'}
        header={
          <View style={{ paddingHorizontal: GUTTER, paddingBottom: 6 }}>
            <Txt kind="title" accessibilityRole="header">{title}</Txt>
            <Txt kind="small" style={{ color: color.muted, marginTop: 2 }}>
              {[note, plural(lectures.length, 'lecture')].filter(Boolean).join(' · ')}
            </Txt>
          </View>
        }
      />
      <MiniPlayer />
    </View>
  );
}
