import { View } from 'react-native';

import type { Lecture } from '@/data/types';
import { useLibrary } from '@/lib/catalogue';
import { color } from '@/lib/theme';

import { Arch } from './Arch';
import { openLecture } from './LectureRow';
import { Txt } from './Txt';
import { Bar, Tap } from './ui';

/** Tall card for the sideways shelves on Home. */
export function LectureCard({ lecture, talk, note, fraction }: { lecture: Lecture; talk?: number; note?: string; fraction?: number }) {
  const lib = useLibrary();
  const speaker = lib.speakerOf(lecture);
  const title = talk === undefined ? lecture.title : lib.talkTitle(lecture, talk);
  return (
    <Tap
      onPress={() => openLecture(lecture.id, talk)}
      accessibilityLabel={[title, speaker?.name, note].filter(Boolean).join(', ')}
      style={{ width: 142 }}
    >
      <Arch speaker={speaker} width={142} />
      {fraction ? <View style={{ marginTop: 8 }}><Bar value={fraction} /></View> : null}
      <Txt kind="item" numberOfLines={2} style={{ marginTop: 9 }}>{title}</Txt>
      <Txt kind="small" numberOfLines={1} style={{ marginTop: 2 }}>{speaker?.name}</Txt>
      {note ? <Txt kind="tiny" numberOfLines={1} style={{ color: color.faint, marginTop: 1 }}>{note}</Txt> : null}
    </Tap>
  );
}
