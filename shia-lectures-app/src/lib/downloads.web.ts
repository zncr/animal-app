import type { Lecture } from '@/data/types';

import { createStore } from './store';
import type { Download, DownloadError } from './downloads';

// Browsers cannot keep files for the app, so the web preview only streams.
export const downloads = createStore<Record<string, Download>>({}, 'downloads');
export const active = createStore<Record<string, number>>({});
export const downloadError = createStore<DownloadError>(null);
export const canDownload = false;
export const localUri = (_talk: string): string | null => null;
export function download(_lecture: Lecture, _indexes: number[]): void {}
export function cancelDownload(_talk: string): void {}
export function removeDownload(_talk: string): void {}
export async function importAudio(_lecture: Lecture, _index: number): Promise<boolean> {
  return false;
}
