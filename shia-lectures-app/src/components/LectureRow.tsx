import { router } from 'expo-router';
import { memo } from 'react';
import { View } from 'react-native';

import type { Lecture } from '@/data/types';
import { useLibrary } from '@/lib/catalogue';
import { downloads } from '@/lib/downloads';
import { plural } from '@/lib/format';
import { useStore } from '@/lib/store';
import { GUTTER, color } from '@/lib/theme';

import { Arch } from './Arch';
import { Txt } from './Txt';
import { Bar, Icon, Tap } from './ui';

export const openLecture = (id: number, talk?: number) =>
  router.push({ pathname: '/lecture/[id]', params: talk === undefined ? { id } : { id, talk } });

type Props = {
  lecture: Lecture;
  /** Point at one talk inside the lecture. */
  talk?: number;
  /** Replaces the usual "12 parts · Rajab 2026". */
  note?: string;
  fraction?: number;
  hideSpeaker?: boolean;
};

export const LectureRow = memo(function LectureRow({ lecture, talk, note, fraction, hideSpeaker }: Props) {
  const lib = useLibrary();
  const files = useStore(downloads);
  const speaker = lib.speakerOf(lecture);
  const listen = (talk === undefined ? lecture.talks : [lecture.talks[talk]]).some((t) => t?.audio || files[t?.id]);
  const title = talk === undefined ? lecture.title : lib.talkTitle(lecture, talk);
  const parts = lecture.talks.length > 1 ? plural(lecture.talks.length, 'part') : '';
  const line = note ?? (talk === undefined ? [parts, lib.when(lecture)] : [lecture.title]).filter(Boolean).join(' · ');
  return (
    <Tap
      onPress={() => openLecture(lecture.id, talk)}
      accessibilityLabel={[title, speaker?.name, line, listen ? 'audio available' : ''].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingHorizontal: GUTTER, paddingVertical: 9 }}
    >
      <Arch speaker={speaker} width={52} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt kind="item" numberOfLines={2}>{title}</Txt>
        {hideSpeaker ? null : <Txt kind="small" numberOfLines={1}>{speaker?.name}</Txt>}
        {line ? <Txt kind="tiny" numberOfLines={1} style={{ color: color.faint }}>{line}</Txt> : null}
        {fraction ? <View style={{ marginTop: 5 }}><Bar value={fraction} /></View> : null}
      </View>
      {listen ? <Icon name="headset" size={17} tint={color.gold} /> : null}
    </Tap>
  );
});
