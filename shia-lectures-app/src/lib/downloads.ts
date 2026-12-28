import { Directory, File, Paths } from 'expo-file-system';
import type { DownloadTask } from 'expo-file-system';

import type { Lecture } from '@/data/types';

import { createStore } from './store';

export type Download = {
  /** Name only: iOS moves the app's folder on every update, so full paths go stale. */
  file: string;
  bytes: number;
  lecture: number;
  from: 'site' | 'phone';
  at: number;
};

/** Keyed by talk id. */
export const downloads = createStore<Record<string, Download>>({}, 'downloads');
/** Talk id -> 0..1 while downloading. -1 means waiting its turn. */
export const active = createStore<Record<string, number>>({});

export const canDownload = true;

const folder = () => {
  const dir = new Directory(Paths.document, 'audio');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
};

export function localUri(talk: string): string | null {
  const d = downloads.get()[talk];
  if (!d) return null;
  const f = new File(folder(), d.file);
  return f.exists ? f.uri : null;
}

const extension = (name: string) => /\.(mp3|m4a|aac|ogg|opus|wav|flac)(?:$|[?#])/i.exec(name)?.[1].toLowerCase() ?? 'mp3';

type Job = { talk: string; url: string; lecture: number };
const queue: Job[] = [];
let current: { talk: string; task: DownloadTask } | null = null;

const drop = (talk: string) =>
  active.set((a) => {
    const { [talk]: _, ...rest } = a;
    return rest;
  });

export type DownloadError = { talk: string; message: string } | null;
export const downloadError = createStore<DownloadError>(null);

async function pump(): Promise<void> {
  if (current) return;
  const job = queue.shift();
  if (!job) return;
  const name = `${job.talk}.${extension(job.url)}`;
  // Finished files are renamed into place, so a half file is never played.
  const part = new File(folder(), `${name}.part`);
  try {
    if (part.exists) part.delete();
    const task = File.createDownloadTask(job.url, part, {
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (totalBytes > 0) active.set((a) => (job.talk in a ? { ...a, [job.talk]: bytesWritten / totalBytes } : a));
      },
    });
    current = { talk: job.talk, task };
    active.set((a) => ({ ...a, [job.talk]: 0 }));
    const got = await task.downloadAsync();
    if (got) {
      const done = new File(folder(), name);
      if (done.exists) done.delete();
      await part.move(done);
      const bytes = done.size ?? 0;
      downloads.set((d) => ({ ...d, [job.talk]: { file: name, bytes, lecture: job.lecture, from: 'site', at: Date.now() } }));
    }
  } catch (e) {
    if (job.talk in active.get()) {
      console.warn('Download failed', job.url, e);
      downloadError.set({ talk: job.talk, message: 'The download did not finish. Check your connection and free space, then try again.' });
    }
    try {
      const left = new File(folder(), `${name}.part`);
      if (left.exists) left.delete();
    } catch {}
  } finally {
    drop(job.talk);
    current = null;
    void pump();
  }
}

export function download(lecture: Lecture, indexes: number[]): void {
  downloadError.set(null);
  for (const i of indexes) {
    const talk = lecture.talks[i];
    if (!talk?.audio || talk.id in active.get() || localUri(talk.id)) continue;
    active.set((a) => ({ ...a, [talk.id]: -1 }));
    queue.push({ talk: talk.id, url: talk.audio, lecture: lecture.id });
  }
  void pump();
}

export function cancelDownload(talk: string): void {
  const waiting = queue.findIndex((j) => j.talk === talk);
  if (waiting >= 0) queue.splice(waiting, 1);
  drop(talk);
  if (current?.talk === talk) current.task.cancel();
}

export function removeDownload(talk: string): void {
  const d = downloads.get()[talk];
  if (!d) return;
  const f = new File(folder(), d.file);
  if (f.exists) f.delete();
  downloads.set(({ [talk]: _, ...rest }) => rest);
}

/** Attach an audio file the person already has on their phone. Returns false if they cancelled. */
export async function importAudio(lecture: Lecture, index: number): Promise<boolean> {
  const picked = await File.pickFileAsync({ mimeTypes: 'audio/*' });
  if (picked.canceled) return false;
  const talk = lecture.talks[index].id;
  const name = `${talk}-own.${extension(picked.result.name)}`;
  removeDownload(talk);
  const target = new File(folder(), name);
  if (target.exists) target.delete();
  await picked.result.copy(target);
  downloads.set((d) => ({ ...d, [talk]: { file: name, bytes: target.size ?? 0, lecture: lecture.id, from: 'phone', at: Date.now() } }));
  return true;
}
