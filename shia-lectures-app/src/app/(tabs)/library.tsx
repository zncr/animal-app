import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Arch } from '@/components/Arch';
import { LectureRow } from '@/components/LectureRow';
import { Txt } from '@/components/Txt';
import { Chip, ChipRow, Empty, Tap } from '@/components/ui';
import { useLibrary } from '@/lib/catalogue';
import { canDownload, downloads } from '@/lib/downloads';
import { megabytes, minutesLeft, plural } from '@/lib/format';
import { useStore } from '@/lib/store';
import { GUTTER, color } from '@/lib/theme';
import { continueList, following, fraction, progress, saved } from '@/lib/user';

type Shelf = 'saved' | 'downloads' | 'continue' | 'following';

export default function MyLibrary() {
  const { top } = useSafeAreaInsets();
  const lib = useLibrary();
  const [shelf, setShelf] = useState<Shelf>('saved');
  const savedList = useStore(saved).flatMap((id) => lib.lecture(id) ?? []);
  const files = Object.entries(useStore(downloads)).sort((a, b) => b[1].at - a[1].at);
  const recent = continueList(lib, useStore(progress));
  const follows = useStore(following).flatMap((id) => lib.term(id) ?? []);
  const browse = () => router.navigate('/browse');

  return (
    <View style={{ flex: 1, paddingTop: top }}>
      <Txt kind="title" accessibilityRole="header" style={{ paddingHorizontal: GUTTER, paddingVertical: 10 }}>My library</Txt>
      <ChipRow>
        <Chip label="Saved" on={shelf === 'saved'} onPress={() => setShelf('saved')} />
        {canDownload ? <Chip label="Downloads" on={shelf === 'downloads'} onPress={() => setShelf('downloads')} /> : null}
        <Chip label="Continue" on={shelf === 'continue'} onPress={() => setShelf('continue')} />
        <Chip label="Following" on={shelf === 'following'} onPress={() => setShelf('following')} />
      </ChipRow>
      <ScrollView contentContainerStyle={{ paddingBottom: 32, paddingTop: 10 }}>
        {shelf === 'saved' ? (
          savedList.length ? savedList.map((l) => <LectureRow key={l.id} lecture={l} />) : (
            <Empty title="Nothing saved yet" body="Tap the bookmark on any lecture to keep it here." action="Browse speakers" onPress={browse} />
          )
        ) : null}

        {shelf === 'downloads' ? (
          files.length ? (
            <>
              <Txt kind="small" style={{ paddingHorizontal: GUTTER, paddingBottom: 6 }}>
                {plural(files.length, 'talk')} · {megabytes(files.reduce((n, [, f]) => n + f.bytes, 0))} on this phone
              </Txt>
              {files.map(([id, f]) => {
                const hit = lib.talk(id);
                return hit ? (
                  <LectureRow key={id} lecture={hit.lecture} talk={hit.index} note={`${megabytes(f.bytes)}${f.from === 'phone' ? ' · your file' : ''}`} />
                ) : null;
              })}
            </>
          ) : (
            <Empty
              title="No audio on this phone"
              body="Open a lecture and tap Download audio to listen offline. If it only has video, you can add an audio file of your own."
            />
          )
        ) : null}

        {shelf === 'continue' ? (
          recent.length ? recent.map((r) => (
            <LectureRow
              key={r.lecture.id}
              lecture={r.lecture}
              talk={r.index}
              fraction={fraction(r.progress)}
              note={r.progress ? minutesLeft(r.progress.position, r.progress.duration) : `Up next: part ${r.index + 1}`}
            />
          )) : <Empty title="Nothing in progress" body="Lectures you start will wait for you here, at the minute you stopped." />
        ) : null}

        {shelf === 'following' ? (
          follows.length ? follows.map((s) => (
            <Tap
              key={s.id}
              onPress={() => router.push({ pathname: '/speaker/[id]', params: { id: s.id } })}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: GUTTER, paddingVertical: 9 }}
            >
              <Arch speaker={s} width={52} />
              <View style={{ flex: 1 }}>
                <Txt kind="item">{s.name}</Txt>
                <Txt kind="small" style={{ color: color.muted }}>{plural(lib.withTerm(s.id).length, 'lecture')}</Txt>
              </View>
            </Tap>
          )) : <Empty title="Not following anyone yet" body="Follow a speaker to find them quickly here." action="Browse speakers" onPress={browse} />
        ) : null}
      </ScrollView>
    </View>
  );
}
