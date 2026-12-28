import type { Library } from '@/data/library';
import type { Lecture } from '@/data/types';

import { createStore } from './store';

/** Lecture ids, newest first. */
export const saved = createStore<number[]>([], 'saved');
/** Speaker ids. */
export const following = createStore<number[]>([], 'following');

export type Settings = {
  /** Days to shift the Islamic date, for local moon sighting. */
  hijriOffset: number;
  alerts: 'off' | 'following' | 'all';
  rate: number;
};
export const settings = createStore<Settings>({ hijriOffset: 0, alerts: 'off', rate: 1 }, 'settings');

export type Progress = { lecture: number; position: number; duration: number; at: number };
/** Keyed by talk (YouTube video) id. */
export const progress = createStore<Record<string, Progress>>({}, 'progress');

export const toggle = (list: number[], id: number) =>
  list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];

export function recordProgress(talk: string, lecture: number, position: number, duration: number) {
  if (position < 5 && !progress.get()[talk]) return;
  progress.set((p) => ({ ...p, [talk]: { lecture, position, duration, at: Date.now() } }));
}

export const fraction = (p?: Progress) => (p && p.duration > 0 ? Math.min(1, p.position / p.duration) : 0);
export const isFinished = (p?: Progress) => !!p && p.duration > 0 && p.duration - p.position < Math.max(20, p.duration * 0.03);
/** Where to start playing: finished talks begin again. */
export const resumeAt = (p?: Progress) => (p && !isFinished(p) ? Math.max(0, p.position - 3) : 0);

/**
 * Where to carry on in each lecture, most recent first. After a finished part
 * that is the next part; a lecture finished to the end drops off.
 */
export function continueList(lib: Library, all: Record<string, Progress>): { lecture: Lecture; index: number; progress?: Progress }[] {
  const seen = new Set<number>();
  return Object.entries(all)
    .sort((a, b) => b[1].at - a[1].at)
    .flatMap(([talk, p]) => {
      const hit = lib.talk(talk);
      if (!hit || seen.has(hit.lecture.id)) return [];
      seen.add(hit.lecture.id);
      if (!isFinished(p)) return [{ lecture: hit.lecture, index: hit.index, progress: p }];
      const next = hit.lecture.talks[hit.index + 1];
      const after = next && all[next.id];
      return next && !isFinished(after) ? [{ lecture: hit.lecture, index: hit.index + 1, progress: after }] : [];
    });
}
