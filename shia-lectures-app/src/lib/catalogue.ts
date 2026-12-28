import seed from '@assets/data/catalogue.json';

import { Library } from '@/data/library';
import { mergeCatalogue } from '@/data/merge';
import { LECTURE_FIELDS, lectureFromWp, termFromWp } from '@/data/normalise';
import type { WpLecture, WpTerm } from '@/data/normalise';
import { TERM_KINDS } from '@/data/types';
import type { Catalogue, Term, TermKind } from '@/data/types';

import { readCatalogue, writeCatalogue } from './cache';
import { PLUGIN, WP, request } from './site';
import { createStore, useStore } from './store';

export type Features = { ask: boolean; alerts: boolean };

export const library = createStore<Library>(new Library(seed as unknown as Catalogue));
export const features = createStore<Features>({ ask: false, alerts: false }, 'features');
export const syncState = createStore<{ busy: boolean; failed: boolean }>({ busy: false, failed: false });

export const useLibrary = () => useStore(library);

async function page<T>(path: string, n: number): Promise<{ items: T[]; pages: number; total: number }> {
  const res = await request(`${WP}/${path}${path.includes('?') ? '&' : '?'}page=${n}`);
  if (!res.ok) throw new Error(`${res.status} from ${path}`);
  return {
    items: (await res.json()) as T[],
    pages: Number(res.headers.get('x-wp-totalpages') ?? 1),
    total: Number(res.headers.get('x-wp-total') ?? 0),
  };
}

async function everyPage<T>(path: string): Promise<T[]> {
  const first = await page<T>(path, 1);
  const out = first.items;
  for (let n = 2; n <= first.pages; n++) out.push(...(await page<T>(path, n)).items);
  return out;
}

async function pluginConfig(): Promise<(Features & { popular?: number[] }) | null> {
  const res = await request(`${PLUGIN}/config`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} from plugin`);
  return res.json();
}

async function sync(): Promise<void> {
  const old = library.get().catalogue;
  const syncedAt = new Date().toISOString();
  // A day of overlap covers the website and phone being in different time zones.
  const since = new Date(new Date(old.syncedAt).getTime() - 26 * 3_600_000).toISOString().slice(0, 19);

  const [changed, count, config, ...lists] = await Promise.all([
    everyPage<WpLecture>(`lecture?_fields=${LECTURE_FIELDS}&per_page=100&modified_after=${since}`),
    page<{ id: number }>('lecture?_fields=id&per_page=1', 1),
    pluginConfig().catch(() => undefined),
    ...TERM_KINDS.map((k) => everyPage<WpTerm>(`${k}?_fields=id,name,slug,count,app_photo&per_page=100`)),
  ]);

  const terms = {} as Record<TermKind, Term[]>;
  TERM_KINDS.forEach((k, i) => (terms[k] = lists[i].map(termFromWp)));
  const update = {
    syncedAt,
    changed: changed.map(lectureFromWp),
    terms,
    popular: config?.popular,
  };
  let next = mergeCatalogue(old, update);
  if (next.lectures.length !== count.total) {
    // Something was deleted or unpublished on the website.
    const ids = await everyPage<{ id: number }>('lecture?_fields=id&per_page=100');
    next = mergeCatalogue(old, { ...update, keep: new Set(ids.map((x) => x.id)) });
  }
  library.set(new Library(next));
  writeCatalogue(next);
  // `undefined` means the check itself failed, so keep what was known.
  if (config !== undefined) features.set({ ask: !!config?.ask, alerts: !!config?.alerts });
}

let running: Promise<void> | null = null;

/** Brings the catalogue up to date. Skips if it was checked within the hour, unless forced. */
export function refresh(force = false): Promise<void> {
  if (running) return running;
  if (!force && Date.now() - new Date(library.get().catalogue.syncedAt).getTime() < 3_600_000) return Promise.resolve();
  syncState.set({ busy: true, failed: false });
  running = sync()
    .then(() => syncState.set({ busy: false, failed: false }))
    .catch((e) => {
      console.warn('Catalogue refresh failed', e);
      syncState.set({ busy: false, failed: true });
    })
    .finally(() => {
      running = null;
    });
  return running;
}

export async function loadCatalogue(): Promise<void> {
  try {
    const cached = await readCatalogue();
    // An app update can ship a newer starter copy than the phone has saved.
    if (cached && cached.syncedAt > library.get().catalogue.syncedAt) library.set(new Library(cached));
  } catch (e) {
    console.warn('Saved catalogue could not be read', e);
  }
}
