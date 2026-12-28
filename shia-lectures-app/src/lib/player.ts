import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';

import type { Lecture } from '@/data/types';

import { library } from './catalogue';
import { localUri } from './downloads';
import { createStore } from './store';
import { progress, recordProgress, resumeAt, settings } from './user';

export type PlayerState = {
  /** What is loaded, or null when the player is closed. */
  now: { lecture: number; index: number; talk: string } | null;
  playing: boolean;
  loading: boolean;
  failed: boolean;
  position: number;
  duration: number;
  /** When the sleep timer stops playback, or 'end' for the end of this talk. */
  sleep: number | 'end' | null;
};

const idle: PlayerState = { now: null, playing: false, loading: false, failed: false, position: 0, duration: 0, sleep: null };
export const player = createStore<PlayerState>(idle);

export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

let audio: AudioPlayer | null = null;
let resumeTo = 0;
let lastSaved = 0;

export const audioSource = (lecture: Lecture, index: number): string | null => {
  const talk = lecture.talks[index];
  return talk ? (localUri(talk.id) ?? talk.audio ?? null) : null;
};

function ensure(): AudioPlayer {
  if (audio) return audio;
  audio = createAudioPlayer(null, { updateInterval: 500 });
  audio.addListener('playbackStatusUpdate', (s) => {
    const { now, sleep } = player.get();
    if (!now || !audio) return;
    if (s.isLoaded && resumeTo > 0) {
      const to = resumeTo;
      resumeTo = 0;
      void audio.seekTo(to);
      return;
    }
    const failed = !!s.error;
    player.set((p) => ({
      ...p,
      playing: s.playing,
      loading: !failed && (!s.isLoaded || (s.isBuffering && !s.playing)),
      failed,
      position: s.isLoaded ? s.currentTime : p.position,
      duration: s.duration || p.duration,
    }));
    if (s.isLoaded && s.duration > 0 && (s.didJustFinish || Date.now() - lastSaved > 5000 || !s.playing)) {
      lastSaved = Date.now();
      recordProgress(now.talk, now.lecture, s.didJustFinish ? s.duration : s.currentTime, s.duration);
    }
    if (typeof sleep === 'number' && Date.now() >= sleep) {
      audio.pause();
      player.set((p) => ({ ...p, sleep: null }));
    }
    if (s.didJustFinish) {
      if (sleep === 'end') player.set((p) => ({ ...p, sleep: null }));
      else next();
    }
  });
  return audio;
}

export function play(lecture: Lecture, index: number): boolean {
  const source = audioSource(lecture, index);
  if (!source) return false;
  const talk = lecture.talks[index];
  const state = player.get();
  const a = ensure();
  if (state.now?.talk === talk.id && !state.failed) {
    a.play();
    return true;
  }
  const lib = library.get();
  const speaker = lib.speakerOf(lecture);
  const saved = progress.get()[talk.id];
  resumeTo = resumeAt(saved);
  player.set((p) => ({
    ...p,
    now: { lecture: lecture.id, index, talk: talk.id },
    playing: false,
    loading: true,
    failed: false,
    position: resumeTo,
    duration: saved?.duration ?? 0,
  }));
  setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch((e) =>
    console.warn('Audio mode', e),
  );
  a.replace({ uri: source });
  a.setPlaybackRate(settings.get().rate, 'high');
  // Android only keeps playing with the screen off while these controls are active.
  a.setActiveForLockScreen(
    true,
    { title: lib.talkTitle(lecture, index), artist: speaker?.name, albumTitle: lecture.title, artworkUrl: speaker?.photo },
    { showSeekForward: true, showSeekBackward: true },
  );
  a.play();
  return true;
}

export function togglePlay(): void {
  const { playing, now, failed } = player.get();
  if (!now || !audio) return;
  if (failed) {
    const lecture = library.get().lecture(now.lecture);
    if (lecture) play(lecture, now.index);
  } else if (playing) audio.pause();
  else audio.play();
}

export const pause = () => audio?.pause();

export function seek(seconds: number): void {
  const { duration } = player.get();
  const to = Math.max(0, duration ? Math.min(seconds, duration - 0.5) : seconds);
  player.set((p) => ({ ...p, position: to }));
  void audio?.seekTo(to);
}

export const skip = (by: number) => seek(player.get().position + by);

/** The next talk in the series that has audio. */
export function next(): void {
  const { now } = player.get();
  const lecture = now && library.get().lecture(now.lecture);
  if (!now || !lecture) return;
  for (let i = now.index + 1; i < lecture.talks.length; i++) if (audioSource(lecture, i)) return void play(lecture, i);
}

export function setRate(rate: number): void {
  settings.set((s) => ({ ...s, rate }));
  audio?.setPlaybackRate(rate, 'high');
}

export function setSleep(minutes: number | 'end' | null): void {
  player.set((p) => ({ ...p, sleep: typeof minutes === 'number' ? Date.now() + minutes * 60_000 : minutes }));
}

export function close(): void {
  audio?.pause();
  audio?.clearLockScreenControls();
  audio?.remove();
  audio = null;
  player.set(idle);
}
