import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AudioPanel } from '@/components/AudioPanel';
import { Txt } from '@/components/Txt';
import { YouTubePlayer } from '@/components/YouTubePlayer';
import { Bar, Button, Chip, Empty, Icon, IconButton, SectionTitle, Tap, TopBar } from '@/components/ui';
import { videoProblem, youtubeUrl } from '@/components/youtube';
import type { VideoEvent } from '@/components/youtube';
import type { Lecture } from '@/data/types';
import { refresh, syncState, useLibrary } from '@/lib/catalogue';
import {
  active, canDownload, cancelDownload, download, downloadError, downloads, importAudio, removeDownload,
} from '@/lib/downloads';
import { megabytes, plural } from '@/lib/format';
import { pause, play, player } from '@/lib/player';
import { SITE } from '@/lib/site';
import { useStore } from '@/lib/store';
import { GUTTER, color } from '@/lib/theme';
import { following, fraction, isFinished, progress, recordProgress, resumeAt, saved, toggle } from '@/lib/user';

export default function LectureScreen() {
  const params = useLocalSearchParams<{ id: string; talk?: string }>();
  const lib = useLibrary();
  const { busy } = useStore(syncState);
  const [checked, setChecked] = useState(false);
  const id = Number(params.id);
  const lecture = lib.lecture(id);

  // An alert can arrive before the phone has heard about the lecture.
  useEffect(() => {
    if (!lecture && !checked) void refresh(true).then(() => setChecked(true));
  }, [lecture, checked]);

  if (!lecture) {
    return (
      <View style={{ flex: 1 }}>
        <TopBar />
        {busy || !checked ? (
          <ActivityIndicator color={color.gold} style={{ marginTop: 60 }} />
        ) : (
          <Empty title="Lecture not found" body="It may have been removed from the website, or your phone is offline." action="Go to Home" onPress={() => router.replace('/')} />
        )}
      </View>
    );
  }
  return <Details key={id} lecture={lecture} talk={params.talk === undefined ? undefined : Number(params.talk)} />;
}

function startingTalk(lecture: Lecture, talk?: number): number {
  if (talk !== undefined && lecture.talks[talk]) return talk;
  const { now } = player.get();
  if (now?.lecture === lecture.id) return now.index;
  const all = progress.get();
  let best = 0;
  let at = 0;
  lecture.talks.forEach((t, i) => {
    const p = all[t.id];
    if (p && p.at > at) {
      at = p.at;
      best = isFinished(p) && i + 1 < lecture.talks.length ? i + 1 : i;
    }
  });
  return best;
}

function Details({ lecture, talk: asked }: { lecture: Lecture; talk?: number }) {
  const lib = useLibrary();
  const { bottom } = useSafeAreaInsets();
  const files = useStore(downloads);
  const busy = useStore(active);
  const error = useStore(downloadError);
  const watched = useStore(progress);
  const { now, playing } = useStore(player);
  const isSaved = useStore(saved).includes(lecture.id);
  const follows = useStore(following);

  const [index, setIndex] = useState(() => startingTalk(lecture, asked));
  const [video, setVideo] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const talk = lecture.talks[index];
  const speaker = lib.speakerOf(lecture);
  const canListen = (i: number) => !!(lecture.talks[i].audio || files[lecture.talks[i].id]);
  const listening = canListen(index) && !video;
  const series = lecture.talks.length > 1;
  const withAudio = lecture.talks.flatMap((t, i) => (t.audio ? [i] : []));
  const toDownload = withAudio.filter((i) => !files[lecture.talks[i].id] && !(lecture.talks[i].id in busy));

  // Follow along when the audio player moves to the next part by itself.
  const playingIndex = now?.lecture === lecture.id ? now.index : null;
  useEffect(() => {
    if (playingIndex !== null && !video) setIndex(playingIndex);
  }, [playingIndex, video]);

  const choose = (i: number) => {
    setProblem(null);
    setIndex(i);
    if (canListen(i) && !video) play(lecture, i);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  const talkId = talk.id;
  const onVideo = useCallback(
    (e: VideoEvent) => {
      if (e.type === 'playing') pause();
      if (e.type === 'time') recordProgress(talkId, lecture.id, e.position, e.duration);
      if (e.type === 'error') setProblem(videoProblem(e.code));
    },
    [talkId, lecture.id],
  );

  const addOwn = async () => {
    try {
      if (await importAudio(lecture, index)) {
        setVideo(false);
        setProblem(null);
      }
    } catch (e) {
      console.warn(e);
      Alert.alert('That file could not be added', 'Choose an audio file such as MP3 or M4A, and check that your phone has free space.');
    }
  };

  const remove = (id: string) => {
    const own = files[id]?.from === 'phone';
    Alert.alert(
      own ? 'Remove your audio file?' : 'Remove this download?',
      own ? 'The copy inside this app will be deleted. Your original file stays where it is.' : 'You can download it again at any time.',
      [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => removeDownload(id) }],
    );
  };

  const details = [
    lib.when(lecture),
    lib.names(lecture, 'language').join(', '),
    lib.names(lecture, 'location').join(', '),
  ].filter(Boolean);
  const file = files[talk.id];

  return (
    <View style={{ flex: 1 }}>
      <TopBar
        right={
          <>
            <IconButton
              icon={isSaved ? 'bookmark' : 'bookmark-outline'}
              label={isSaved ? 'Remove from saved' : 'Save lecture'}
              selected={isSaved}
              tint={isSaved ? color.gold : color.text}
              onPress={() => saved.set((s) => toggle(s, lecture.id))}
            />
            <IconButton
              icon="share-outline"
              label="Share"
              onPress={() => void Share.share({ message: `${lecture.title}, ${speaker?.name ?? ''}\n${SITE}/lecture/${lecture.slug}/` })}
            />
          </>
        }
      />
      <ScrollView ref={scroll} stickyHeaderIndices={listening ? undefined : [0]} contentContainerStyle={{ paddingBottom: bottom + 32 }}>
        {listening ? (
          <AudioPanel lecture={lecture} index={index} />
        ) : (
          <YouTubePlayer id={talk.id} start={resumeAt(watched[talk.id]) || (talk.start ?? 0)} onEvent={onVideo} />
        )}

        <View style={{ paddingHorizontal: GUTTER, paddingTop: 16 }}>
          {problem && !listening ? (
            <View accessibilityLiveRegion="polite" style={{ backgroundColor: color.high, borderRadius: 10, padding: 14, gap: 10, marginBottom: 16 }}>
              <Txt kind="body">{problem}</Txt>
              <Button label="Open in YouTube" icon="logo-youtube" quiet onPress={() => void Linking.openURL(youtubeUrl(talk.id))} />
            </View>
          ) : null}
          <Txt kind="title" accessibilityRole="header">{series ? lib.talkTitle(lecture, index) : lecture.title}</Txt>
          {series ? <Txt kind="small" style={{ marginTop: 4 }}>{lecture.title} · Part {index + 1} of {lecture.talks.length}</Txt> : null}
          {speaker ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 12 }}>
              <Tap onPress={() => router.push({ pathname: '/speaker/[id]', params: { id: speaker.id } })} style={{ flexShrink: 1, minHeight: 40, justifyContent: 'center' }}>
                <Txt kind="item" style={{ color: color.gold }}>{speaker.name}</Txt>
              </Tap>
              <Chip
                label={follows.includes(speaker.id) ? 'Following' : 'Follow'}
                on={follows.includes(speaker.id)}
                onPress={() => following.set((f) => toggle(f, speaker.id))}
              />
            </View>
          ) : null}
          <Txt kind="small" style={{ marginTop: 6 }}>{details.join(' · ')}</Txt>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
            {canDownload && canListen(index) ? (
              file ? (
                <Button quiet icon="checkmark-circle" label={`${file.from === 'phone' ? 'Your audio' : 'Downloaded'} · ${megabytes(file.bytes)}`} onPress={() => remove(talk.id)} />
              ) : talk.id in busy ? (
                <Button quiet icon="close" label={busy[talk.id] < 0 ? 'Waiting' : `Downloading ${Math.round(busy[talk.id] * 100)}%`} onPress={() => cancelDownload(talk.id)} />
              ) : (
                <Button icon="arrow-down" label="Download audio" onPress={() => download(lecture, [index])} />
              )
            ) : null}
            {canDownload && !canListen(index) ? <Button quiet icon="musical-notes" label="Add audio from phone" onPress={() => void addOwn()} /> : null}
            {canListen(index) ? (
              <Button
                quiet
                icon={video ? 'headset' : 'videocam'}
                label={video ? 'Listen' : 'Watch'}
                onPress={() => {
                  if (!video) pause();
                  setVideo(!video);
                }}
              />
            ) : null}
            {!listening && !problem ? <Button quiet icon="logo-youtube" label="Open in YouTube" onPress={() => void Linking.openURL(youtubeUrl(talk.id))} /> : null}
          </View>
          {error && lecture.talks.some((t) => t.id === error.talk) ? (
            <Txt kind="small" accessibilityLiveRegion="polite" style={{ color: color.danger, marginTop: 10 }}>{error.message}</Txt>
          ) : null}
        </View>

        {series ? (
          <>
            <SectionTitle
              title={`All ${lecture.talks.length} parts`}
              action={canDownload && toDownload.length > 1 ? `Download ${toDownload.length}` : undefined}
              onPress={() => download(lecture, toDownload)}
            />
            {lecture.talks.map((t, i) => {
              const p = watched[t.id];
              const on = i === index;
              return (
                <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 8, backgroundColor: on ? color.raised : undefined }}>
                  <Tap
                    onPress={() => choose(i)}
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`Part ${i + 1}, ${lib.talkTitle(lecture, i)}${isFinished(p) ? ', finished' : ''}`}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: GUTTER, paddingVertical: 11, minHeight: 56 }}
                  >
                    <View style={{ width: 26, alignItems: 'center' }}>
                      {on && playing && now?.talk === t.id ? (
                        <Icon name="volume-high" size={18} tint={color.gold} />
                      ) : isFinished(p) ? (
                        <Icon name="checkmark" size={18} tint={color.gold} />
                      ) : (
                        <Txt kind="heading" style={{ color: on ? color.gold : color.faint }}>{i + 1}</Txt>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt kind="item" numberOfLines={2} style={{ color: on ? color.cream : color.text }}>{lib.talkTitle(lecture, i)}</Txt>
                      {p && !isFinished(p) ? <View style={{ marginTop: 6 }}><Bar value={fraction(p)} /></View> : null}
                    </View>
                  </Tap>
                  <PartAudio lecture={lecture} index={i} onRemove={remove} />
                </View>
              );
            })}
            {withAudio.length > 0 && withAudio.length < lecture.talks.length ? (
              <Txt kind="small" style={{ paddingHorizontal: GUTTER, paddingTop: 12 }}>
                Audio is available for {plural(withAudio.length, 'part')} of {lecture.talks.length}.
              </Txt>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function PartAudio({ lecture, index, onRemove }: { lecture: Lecture; index: number; onRemove: (id: string) => void }) {
  const files = useStore(downloads);
  const busy = useStore(active);
  const { id, audio } = lecture.talks[index];
  const part = `part ${index + 1}`;
  if (files[id]) return <IconButton icon="checkmark-circle" tint={color.gold} size={20} label={`Remove audio for ${part}`} onPress={() => onRemove(id)} />;
  if (id in busy) {
    return (
      <Tap onPress={() => cancelDownload(id)} accessibilityLabel={`Cancel download of ${part}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Txt kind="tiny" style={{ color: color.gold }}>{busy[id] < 0 ? '…' : `${Math.round(busy[id] * 100)}%`}</Txt>
      </Tap>
    );
  }
  if (!audio) return null;
  if (!canDownload) return <View style={{ width: 44, alignItems: 'center' }}><Icon name="headset" size={17} tint={color.gold} /></View>;
  return <IconButton icon="arrow-down-circle-outline" size={22} tint={color.muted} label={`Download ${part}`} onPress={() => download(lecture, [index])} />;
}
