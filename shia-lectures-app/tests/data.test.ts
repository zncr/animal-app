import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { OCCASIONS, occasionLectures, seasonFor, upcoming } from '../src/data/calendar.ts';
import { daysUntil, toHijri } from '../src/data/hijri.ts';
import { Library } from '../src/data/library.ts';
import { mergeCatalogue } from '../src/data/merge.ts';
import { decodeEntities, lectureFromWp, talksFromHtml } from '../src/data/normalise.ts';
import { searchKey, shortTalkTitle } from '../src/data/text.ts';
import type { Catalogue } from '../src/data/types.ts';

const catalogue: Catalogue = JSON.parse(readFileSync(new URL('../assets/data/catalogue.json', import.meta.url), 'utf8'));
const library = new Library(catalogue);

test('reads lazy-loaded embeds, not their placeholder', () => {
  const html =
    '<p><iframe title="Night 1 &amp;#8211; Part A" data-src="https://www.youtube.com/embed/iS4cyWnG3zA?start=7&#038;feature=oembed" src="data:image/svg+xml;base64,AAA"></iframe></p>' +
    '<iframe title="Dup" src="https://www.youtube.com/embed/iS4cyWnG3zA"></iframe>' +
    '<iframe title="List" src="https://www.youtube.com/embed/videoseries?list=PL123"></iframe>' +
    'https://www.youtube.com/watch?v=o47ShKbQBxs';
  assert.deepEqual(talksFromHtml(html, { iS4cyWnG3zA: 'https://x.org/a.mp3' }), [
    { id: 'iS4cyWnG3zA', title: 'Night 1 – Part A', start: 7, audio: 'https://x.org/a.mp3' },
    { id: 'o47ShKbQBxs', title: '' },
  ]);
});

test('accepts the empty array PHP sends for no audio', () => {
  const l = lectureFromWp({ id: 1, slug: 'a', date: '2026-01-01', title: { rendered: 'A &#038; B' }, content: { rendered: '' }, app_audio: [] });
  assert.equal(l.title, 'A & B');
  assert.deepEqual(l.talks, []);
  assert.equal(decodeEntities('Qur&#039;an&nbsp; x'), "Qur'an x");
});

test('shortens talk titles without losing the subject', () => {
  const t = (title: string, speaker: string, i = 0, series = '') => shortTalkTitle(title, speaker, i, series);
  assert.equal(t('Night 6 - Hajj Hassanain Rajabali', 'Hajj Hassanain Rajabali'), 'Night 6');
  assert.equal(t('Birth of Imam Ali (as) by Shaykh Nabil Awan', 'Sheikh Nabil Awan'), 'Birth of Imam Ali (as)');
  assert.equal(t('4. The Attack | Sayed Ammar Nakshawani | Muharram 2026', 'Sayed Ammar Nakshawani', 3, 'Muharram Series 2026'), 'The Attack');
  assert.equal(t('Muharram 3', 'X', 2, 'Muharram Series 2026'), 'Muharram 3');
  assert.equal(t('🔴 LIVE: Ashura', 'X'), 'Ashura');
  assert.equal(t('Sheikh Nabil Awan', 'Sheikh Nabil Awan'), 'Sheikh Nabil Awan');
  assert.equal(t('', 'X', 4), 'Part 5');
});

test('no lecture in the real library ends up without a talk title', () => {
  for (const l of library.lectures) l.talks.forEach((_, i) => assert.ok(library.talkTitle(l, i).trim(), `${l.slug} ${i}`));
});

test('different spellings find the same things', () => {
  for (const [a, b] of [['shaykh', 'sheikh'], ['Fatemah', 'Fatima'], ['Ramadhan', 'Ramadan'], ['Husayn', 'Hussain'], ['Muḥarram', 'muharram'], ['Mohammed', 'Muhammad']])
    assert.equal(searchKey(a), searchKey(b));
  assert.equal(library.search('syed nakshawani').speakers.length, 1);
  assert.ok(library.search('nakshawani muharram 2024').lectures.length > 0);
  assert.ok(library.search('patience').talks.length > 0);
  assert.equal(library.search('zzzz').lectures.length, 0);
});

test('Hijri dates agree with the Umm al-Qura calendar for ten years', () => {
  const icu = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' });
  for (let i = 0; i < 3650; i++) {
    const d = new Date(2025, 5, 26 + i, 12);
    const p = Object.fromEntries(icu.formatToParts(d).map((x) => [x.type, parseInt(x.value)]));
    assert.deepEqual(toHijri(d), { year: p.year, month: p.month, day: p.day }, d.toDateString());
  }
  assert.deepEqual(toHijri(new Date(2026, 11, 28), 1), { year: 1448, month: 7, day: 20 });
});

test('counts days to occasions, including the last day of a month', () => {
  const today = { year: 1448, month: 7, day: 19 };
  assert.equal(daysUntil(today, 7, 25), 6);
  assert.equal(daysUntil(today, 7, 19), 0);
  for (let i = 0; i < 400; i++) {
    const start = new Date(2026, 0, 1 + i, 12);
    for (const o of [{ month: 2, day: 30 }, { month: 1, day: 10 }]) {
      const n = daysUntil(toHijri(start), o.month, o.day);
      const hit = toHijri(new Date(2026, 0, 1 + i + n, 12));
      assert.equal(hit.month, o.month);
      assert.ok(n >= 0 && n < 356);
      if (o.day === 30) assert.equal(toHijri(new Date(2026, 0, 2 + i + n, 12)).day, 1);
      else assert.equal(hit.day, o.day);
    }
  }
  assert.equal(upcoming(today, 3)[0].title, 'Martyrdom of Imam Musa al-Kadhim (as)');
});

test('each season on Home exists on the website', () => {
  for (let month = 1; month <= 12; month++)
    for (const day of [1, 12, 25]) {
      const { slug } = seasonFor({ year: 1448, month, day });
      if (slug) assert.ok(library.termBySlug('season', slug), slug);
    }
});

test('occasions pick up their own lectures and no others', () => {
  const titles = (name: string) => occasionLectures(library, OCCASIONS.find((x) => x.title === name)!).map((l) => l.title);
  assert.ok(titles('Birth of Imam Ali (as)').length >= 14);
  assert.ok(titles('Birth of Imam Ali (as)').every((t) => !/hadi|sajjad|rid/i.test(t)));
  assert.ok(titles('Martyrdom of Imam Musa al-Kadhim (as)').length >= 4);
  assert.ok(titles('Passing of Prophet Muhammad (saw) and martyrdom of Imam Hasan (as)').every((t) => !/askari/i.test(t)));
});

test('merging keeps photos and removes deleted lectures', () => {
  const [a, b] = catalogue.lectures;
  const speaker = catalogue.terms.speaker.find((s) => s.photo)!;
  const { photo: _, ...bare } = speaker;
  const next = mergeCatalogue(catalogue, {
    syncedAt: 'now',
    changed: [{ ...a, title: 'New' }],
    terms: { ...catalogue.terms, speaker: [bare] },
    keep: new Set(catalogue.lectures.map((l) => l.id).filter((id) => id !== b.id)),
  });
  assert.equal(next.lectures.length, catalogue.lectures.length - 1);
  assert.equal(next.lectures.find((l) => l.id === a.id)?.title, 'New');
  assert.equal(next.terms.speaker[0].photo, speaker.photo);
  assert.deepEqual(next.popular, catalogue.popular);
});
