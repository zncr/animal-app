import type { Lecture, Talk, Term, TermKind } from './types.ts';

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
};

function decodeOnce(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** WordPress escapes titles once, and embed titles twice. */
export function decodeEntities(s: string): string {
  return decodeOnce(decodeOnce(s)).replace(/\s+/g, ' ').trim();
}

function attr(tag: string, name: string): string | undefined {
  // The boundary matters: the site lazy-loads, so `src` is a placeholder and `data-src` is real.
  return new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1];
}

export function talksFromHtml(html: string, audio: Record<string, string> = {}): Talk[] {
  const talks: Talk[] = [];
  const seen = new Set<string>();
  const add = (id: string, title: string, query: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const talk: Talk = { id, title: decodeEntities(title) };
    const start = Number(/[?&;](?:start|t)=(\d+)/.exec(query)?.[1] ?? 0);
    if (start > 0) talk.start = start;
    if (audio[id]) talk.audio = audio[id];
    talks.push(talk);
  };
  const found = /<iframe\b[^>]*>|https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})[^\s"<]*/gi;
  for (const m of html.matchAll(found)) {
    if (m[1]) {
      add(m[1], '', m[0]);
      continue;
    }
    const src = decodeOnce(attr(m[0], 'data-src') ?? attr(m[0], 'src') ?? '');
    const id = /youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})(?![\w-])/.exec(src)?.[1];
    if (id && id !== 'videoseries') add(id, attr(m[0], 'title') ?? '', src);
  }
  return talks;
}

export type WpLecture = {
  id: number;
  slug: string;
  date: string;
  title: { rendered: string };
  content: { rendered: string };
  /** Added by the companion plugin: video id -> audio file. */
  app_audio?: Record<string, string> | [];
} & Partial<Record<TermKind, number[]>>;

export const LECTURE_FIELDS =
  'id,slug,date,title,content,app_audio,speaker,season,topic,language,location,yr,t';

export function lectureFromWp(wp: WpLecture): Lecture {
  const audio = wp.app_audio && !Array.isArray(wp.app_audio) ? wp.app_audio : {};
  return {
    id: wp.id,
    slug: decodeURIComponent(wp.slug),
    title: decodeEntities(wp.title.rendered),
    date: wp.date,
    talks: talksFromHtml(wp.content.rendered, audio),
    speaker: wp.speaker ?? [],
    season: wp.season ?? [],
    topic: wp.topic ?? [],
    language: wp.language ?? [],
    location: wp.location ?? [],
    yr: wp.yr ?? [],
    t: wp.t ?? [],
  };
}

export type WpTerm = { id: number; name: string; slug: string; count: number; app_photo?: string };

export function termFromWp(wp: WpTerm): Term {
  const term: Term = {
    id: wp.id,
    name: decodeEntities(wp.name),
    slug: decodeURIComponent(wp.slug),
    count: wp.count,
  };
  if (wp.app_photo) term.photo = wp.app_photo;
  return term;
}
