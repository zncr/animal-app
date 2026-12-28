import { router } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Arch } from '@/components/Arch';
import { LectureRow } from '@/components/LectureRow';
import { Txt } from '@/components/Txt';
import { Button, Empty, Icon, IconButton, SectionTitle, Tap } from '@/components/ui';
import { ask } from '@/lib/ask';
import type { Answer } from '@/lib/ask';
import { features, refresh, useLibrary } from '@/lib/catalogue';
import { useStore } from '@/lib/store';
import { GUTTER, color, font } from '@/lib/theme';

const SEARCHES = ['Patience', 'Marriage', 'Tafsir', 'Youth', 'Companions', 'Death', 'Nahjul Balagha', 'Women'];
const QUESTIONS = [
  'A short lecture on dealing with grief',
  'Something for teenagers about identity',
  'Lectures explaining a surah of the Quran',
];

export default function Find() {
  const { top } = useSafeAreaInsets();
  const lib = useLibrary();
  const { ask: canAsk } = useStore(features);
  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim());
  const found = useMemo(() => lib.search(query), [lib, query]);
  const nothing = !found.lectures.length && !found.talks.length && !found.speakers.length;

  const [asked, setAsked] = useState<{ question: string; answer?: Answer; error?: string } | null>(null);
  const submit = async (question: string) => {
    if (question.length < 3) return;
    Keyboard.dismiss();
    setAsked({ question });
    try {
      const answer = await ask(question);
      // The website can know about a lecture that this phone has not fetched yet.
      if (answer.picks.some((p) => !lib.lecture(p.lecture))) await refresh(true);
      setAsked((a) => (a?.question === question ? { question, answer } : a));
    } catch (e) {
      const error = e instanceof Error && e.name !== 'AbortError' && !(e instanceof TypeError)
        ? e.message
        : 'The finder could not be reached. Check your connection. Search still works.';
      setAsked((a) => (a?.question === question ? { question, error } : a));
    }
  };
  const type = (t: string) => {
    setText(t);
    setAsked(null);
  };

  return (
    <View style={{ flex: 1, paddingTop: top }}>
      <Txt kind="title" accessibilityRole="header" style={{ paddingHorizontal: GUTTER, paddingVertical: 10 }}>Find</Txt>
      <View style={{ marginHorizontal: GUTTER, flexDirection: 'row', alignItems: 'center', backgroundColor: color.high, borderRadius: 12, paddingLeft: 14, gap: 8 }}>
        <Icon name="search" size={19} tint={color.muted} />
        <TextInput
          value={text}
          onChangeText={type}
          placeholder={canAsk ? 'Search, or describe what you need' : 'Speaker, topic or title'}
          accessibilityLabel="Search lectures"
          placeholderTextColor={color.muted}
          selectionColor={color.gold}
          returnKeyType="search"
          autoCorrect={false}
          maxLength={300}
          style={{ flex: 1, minHeight: 50, color: color.text, fontFamily: font.body, fontSize: 16, outlineWidth: 0 }}
        />
        {text ? <IconButton icon="close-circle" label="Clear" tint={color.muted} size={20} onPress={() => type('')} /> : <View style={{ width: 8 }} />}
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 32, paddingTop: 8 }}>
        {canAsk && query.length >= 3 && !asked ? (
          <Tap
            onPress={() => void submit(query)}
            style={{ marginHorizontal: GUTTER, marginTop: 8, padding: 14, borderRadius: 12, backgroundColor: color.greenDeep, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Icon name="sparkles" size={20} tint={color.gold} />
            <View style={{ flex: 1 }}>
              <Txt kind="item">Ask the finder</Txt>
              <Txt kind="small" numberOfLines={2}>Get suggestions for “{query}”</Txt>
            </View>
            <Icon name="chevron-forward" size={18} tint={color.muted} />
          </Tap>
        ) : null}

        {asked ? (
          <View accessibilityLiveRegion="polite">
            <SectionTitle title="Suggested for you" action="Close" onPress={() => setAsked(null)} />
            {asked.error ? (
              <Txt kind="body" style={{ paddingHorizontal: GUTTER, color: color.danger }}>{asked.error}</Txt>
            ) : !asked.answer ? (
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingHorizontal: GUTTER, paddingVertical: 12 }}>
                <ActivityIndicator color={color.gold} />
                <Txt kind="body">Looking through the library…</Txt>
              </View>
            ) : (
              <>
                {asked.answer.note ? <Txt kind="body" style={{ paddingHorizontal: GUTTER, marginBottom: 6 }}>{asked.answer.note}</Txt> : null}
                {asked.answer.picks.map((p) => {
                  const lecture = lib.lecture(p.lecture);
                  if (!lecture) return null;
                  const at = lecture.talks.findIndex((t) => t.id === p.video);
                  const talk = at >= 0 && lecture.talks.length > 1 ? at : undefined;
                  return (
                    <View key={p.video} style={{ marginBottom: 6 }}>
                      <LectureRow lecture={lecture} talk={talk} />
                      <Txt kind="small" style={{ paddingLeft: GUTTER + 66, paddingRight: GUTTER }}>{p.reason}</Txt>
                    </View>
                  );
                })}
                <Txt kind="tiny" style={{ paddingHorizontal: GUTTER, marginTop: 14, color: color.faint }}>
                  Picked by AI from lecture titles. It does not give religious rulings. For those, ask your marja&apos;s office.
                </Txt>
              </>
            )}
          </View>
        ) : null}

        {!query ? (
          <>
            <SectionTitle title="Try searching" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: GUTTER }}>
              {SEARCHES.map((s) => <Button key={s} label={s} quiet onPress={() => type(s)} style={{ minHeight: 42 }} />)}
            </View>
            {canAsk ? (
              <>
                <SectionTitle title="Or describe what you need" />
                {QUESTIONS.map((q) => (
                  <Tap key={q} onPress={() => { setText(q); void submit(q); }} style={{ paddingHorizontal: GUTTER, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Icon name="sparkles-outline" size={18} tint={color.gold} />
                    <Txt kind="body" style={{ flex: 1 }}>{q}</Txt>
                  </Tap>
                ))}
              </>
            ) : null}
          </>
        ) : !asked && nothing ? (
          <Empty
            title="No match"
            body={canAsk ? 'Try fewer words, or ask the finder above.' : 'Try fewer words. Different spellings of the same name all work.'}
          />
        ) : !asked ? (
          <>
            {found.speakers.length ? (
              <>
                <SectionTitle title="Speakers" />
                <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: GUTTER }}>
                  {found.speakers.map((s) => (
                    <Tap key={s.id} accessibilityLabel={s.name} onPress={() => router.push({ pathname: '/speaker/[id]', params: { id: s.id } })} style={{ width: 76 }}>
                      <Arch speaker={s} width={76} />
                      <Txt kind="tiny" numberOfLines={3} style={{ textAlign: 'center', marginTop: 6, color: color.text }}>{s.name}</Txt>
                    </Tap>
                  ))}
                </ScrollView>
              </>
            ) : null}
            {found.lectures.length ? <SectionTitle title="Lectures and series" /> : null}
            {found.lectures.map((l) => <LectureRow key={l.id} lecture={l} />)}
            {found.talks.length ? <SectionTitle title="Talks" /> : null}
            {found.talks.map((t) => <LectureRow key={t.talk.id} lecture={t.lecture} talk={t.index} />)}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
