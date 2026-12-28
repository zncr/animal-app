import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Arch } from '@/components/Arch';
import { LectureCard } from '@/components/LectureCard';
import { LectureRow } from '@/components/LectureRow';
import { Star } from '@/components/Star';
import { Txt } from '@/components/Txt';
import { Button, Icon, IconButton, SectionTitle, Tap } from '@/components/ui';
import { OCCASIONS, occasionLectures, seasonFor, upcoming, whenLabel } from '@/data/calendar';
import { HIJRI_MONTHS } from '@/data/hijri';
import { refresh, syncState, useLibrary } from '@/lib/catalogue';
import { minutesLeft } from '@/lib/format';
import { useStore } from '@/lib/store';
import { GUTTER, color, font } from '@/lib/theme';
import { useToday } from '@/lib/today';
import { continueList, fraction, progress } from '@/lib/user';

export default function Home() {
  const { top } = useSafeAreaInsets();
  const lib = useLibrary();
  const today = useToday();
  const { busy } = useStore(syncState);
  const watched = useStore(progress);

  const season = seasonFor(today);
  const term = season.slug ? lib.termBySlug('season', season.slug) : undefined;
  const inSeason = term ? lib.withTerm(term.id).length : 0;
  const { month, day } = today;
  const dates = useMemo(
    () => upcoming(today, 3).map((d) => ({ ...d, count: occasionLectures(lib, d).length })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `today` is a new object on every render
    [lib, month, day],
  );
  const recent = continueList(lib, watched).slice(0, 8);

  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={() => void refresh(true)} tintColor={color.gold} colors={[color.green]} progressViewOffset={top} />}
    >
      <LinearGradient colors={[color.green, color.greenDeep, color.bg]} locations={[0, 0.55, 1]} style={{ paddingTop: top + 6, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -96, top: top + 34, opacity: 0.16 }} pointerEvents="none">
          <Star size={340} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: GUTTER, paddingRight: 10 }}>
          <Star size={30} />
          <Txt kind="heading" style={{ marginLeft: 10, flex: 1, textTransform: 'uppercase' }}>Shia Lectures</Txt>
          <IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
        </View>
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 26 }}>
          <Txt accessible={false} style={{ fontFamily: font.arabic, fontSize: 46, lineHeight: 74, color: color.gold, textAlign: 'left', writingDirection: 'ltr' }}>
            {season.arabic}
          </Txt>
          <Txt kind="hero" accessibilityRole="header">{season.name}</Txt>
          <Txt kind="body" style={{ color: color.text, marginTop: 2 }}>
            {today.day} {HIJRI_MONTHS[today.month - 1]} {today.year}
          </Txt>
          <View style={{ flexDirection: 'row', marginTop: 18 }}>
            {term && inSeason ? (
              <Button
                label={`${inSeason} lectures for ${season.name}`}
                onPress={() => router.push({ pathname: '/list', params: { term: term.id, kind: 'season' } })}
              />
            ) : (
              <Button label="Latest lectures" onPress={() => router.push({ pathname: '/list', params: { show: 'latest' } })} />
            )}
          </View>
        </View>
        <View style={{ marginTop: 26, marginHorizontal: GUTTER }}>
          {dates.map((d, i) => (
            <Tap
              key={d.title}
              disabled={!d.count}
              onPress={() =>
                router.push({ pathname: '/list', params: { occasion: OCCASIONS.findIndex((x) => x.title === d.title) } })
              }
              accessibilityLabel={`${d.title}, ${d.day} ${HIJRI_MONTHS[d.month - 1]}, ${whenLabel(d.inDays)}`}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11,
                borderTopWidth: i ? 1 : 0, borderTopColor: color.line,
              }}
            >
              <View style={{ width: 62 }}>
                <Txt kind="heading" style={{ color: color.gold }}>{d.day === 30 ? 'End' : d.day}</Txt>
                <Txt kind="tiny" numberOfLines={1}>{HIJRI_MONTHS[d.month - 1]}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt kind="item">{d.title}</Txt>
                <Txt kind="small">{whenLabel(d.inDays)}{d.count ? ` · ${d.count} ${d.count === 1 ? 'lecture' : 'lectures'}` : ''}</Txt>
              </View>
              {d.count ? <Icon name="chevron-forward" size={18} tint={color.muted} /> : null}
            </Tap>
          ))}
        </View>
      </LinearGradient>

      {recent.length ? (
        <>
          <SectionTitle title="Pick up where you left off" />
          <Shelf>
            {recent.map((r) => (
              <LectureCard
                key={r.lecture.id}
                lecture={r.lecture}
                talk={r.index}
                fraction={fraction(r.progress)}
                note={r.progress ? minutesLeft(r.progress.position, r.progress.duration) : `Up next: part ${r.index + 1}`}
              />
            ))}
          </Shelf>
        </>
      ) : null}

      <SectionTitle title="Latest" action="See all" onPress={() => router.push({ pathname: '/list', params: { show: 'latest' } })} />
      <Shelf>
        {lib.lectures.slice(0, 10).map((l) => (
          <LectureCard key={l.id} lecture={l} note={lib.when(l)} />
        ))}
      </Shelf>

      <SectionTitle title="Speakers" action="See all" onPress={() => router.navigate('/browse')} />
      <Shelf>
        {lib.terms('speaker').slice(0, 14).map((s) => (
          <Tap
            key={s.id}
            accessibilityLabel={s.name}
            onPress={() => router.push({ pathname: '/speaker/[id]', params: { id: s.id } })}
            style={{ width: 88 }}
          >
            <Arch speaker={s} width={88} />
            <Txt kind="small" numberOfLines={2} style={{ textAlign: 'center', marginTop: 8, color: color.text }}>{s.name}</Txt>
          </Tap>
        ))}
      </Shelf>

      {lib.popular.length ? (
        <>
          <SectionTitle title="Popular" action="See all" onPress={() => router.push({ pathname: '/list', params: { show: 'popular' } })} />
          {lib.popular.slice(0, 5).map((l) => <LectureRow key={l.id} lecture={l} />)}
        </>
      ) : null}
    </ScrollView>
  );
}

function Shelf({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: GUTTER }}>
      {children}
    </ScrollView>
  );
}
