/**
 * Builds the starter copy of the catalogue that ships inside the app, so the
 * first launch is instant and works offline. The app then keeps itself up to
 * date from the website. Run with: npm run seed
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { LECTURE_FIELDS, lectureFromWp, termFromWp } from '../src/data/normalise.ts';
import { TERM_KINDS } from '../src/data/types.ts';
import type { Catalogue, Term, TermKind } from '../src/data/types.ts';

const SITE = 'https://shialectures.org';
const API = `${SITE}/wp-json/wp/v2`;
const UA = { 'User-Agent': 'Mozilla/5.0 (ShiaLecturesApp seed)' };

async function get(url: string): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: UA });
    if (res.ok) return res;
    if (attempt === 3) throw new Error(`${res.status} from ${url}`);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
}

async function all<T>(path: string): Promise<T[]> {
  const join = path.includes('?') ? '&' : '?';
  const first = await get(`${API}/${path}${join}per_page=100&page=1`);
  const pages = Number(first.headers.get('x-wp-totalpages') ?? 1);
  const out = (await first.json()) as T[];
  // Three at a time keeps this gentle on the website.
  for (let p = 2; p <= pages; p += 3) {
    const batch = [p, p + 1, p + 2].filter((n) => n <= pages);
    const got = await Promise.all(batch.map(async (n) => (await get(`${API}/${path}${join}per_page=100&page=${n}`)).json()));
    for (const g of got) out.push(...(g as T[]));
  }
  return out;
}

const syncedAt = new Date().toISOString();
const [lectures, speakersPage, popularPage, ...termLists] = await Promise.all([
  all<any>(`lecture?_fields=${LECTURE_FIELDS}`),
  get(`${SITE}/speakers/`).then((r) => r.text()),
  get(`${SITE}/popular/`).then((r) => r.text()),
  ...TERM_KINDS.map((k) => all<any>(`${k}?_fields=id,name,slug,count,app_photo`)),
]);

const terms = {} as Record<TermKind, Term[]>;
TERM_KINDS.forEach((k, i) => (terms[k] = termLists[i].map(termFromWp)));

const photos = new Map<string, string>();
for (const m of speakersPage.matchAll(/speaker\/([\w%-]+)\/" class="w-grid-item-anchor"[\s\S]*?<img[^>]*?\s(?:data-)?src="(https[^"]+)"/g))
  if (!photos.has(m[1])) photos.set(m[1], m[2]);
for (const s of terms.speaker) s.photo ??= photos.get(s.slug);

const catalogue: Catalogue = { syncedAt, lectures: lectures.map(lectureFromWp), terms, popular: [] };
const bySlug = new Map(catalogue.lectures.map((l) => [l.slug, l.id]));
const popular = new Set<number>();
const main = popularPage.slice(popularPage.indexOf('<main'));
for (const m of main.matchAll(/href="https:\/\/shialectures\.org\/lecture\/([^/"]+)\/"/g)) {
  const id = bySlug.get(decodeURIComponent(m[1]));
  if (id) popular.add(id);
}
catalogue.popular = [...popular];

mkdirSync('assets/data', { recursive: true });
writeFileSync('assets/data/catalogue.json', JSON.stringify(catalogue));
console.log({
  lectures: catalogue.lectures.length,
  talks: catalogue.lectures.reduce((n, l) => n + l.talks.length, 0),
  speakers: terms.speaker.length,
  photos: terms.speaker.filter((s) => s.photo).length,
  popular: catalogue.popular.length,
});
