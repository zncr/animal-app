import { searchKey, shortTalkTitle, words } from './text.ts';
import type { Catalogue, Lecture, Talk, Term, TermKind } from './types.ts';
import { TERM_KINDS } from './types.ts';

export type TalkHit = { lecture: Lecture; talk: Talk; index: number };

type Indexed = { lecture: Lecture; head: string; talks: string[] };

/** Read-only view over a catalogue with the lookups the screens need. */
export class Library {
  readonly lectures: Lecture[];
  readonly popular: Lecture[];
  private byId = new Map<number, Lecture>();
  private termById = new Map<number, Term>();
  private byTerm = new Map<number, Lecture[]>();
  private byTalk = new Map<string, TalkHit>();
  private index: Indexed[] | null = null;
  readonly catalogue: Catalogue;

  constructor(catalogue: Catalogue) {
    this.catalogue = catalogue;
    // A page with no video or audio would be a dead end, so it is left out.
    this.lectures = catalogue.lectures
      .filter((l) => l.talks.length > 0)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
    for (const kind of TERM_KINDS) for (const t of catalogue.terms[kind]) this.termById.set(t.id, t);
    for (const lecture of this.lectures) {
      this.byId.set(lecture.id, lecture);
      lecture.talks.forEach((talk, index) => {
        if (!this.byTalk.has(talk.id)) this.byTalk.set(talk.id, { lecture, talk, index });
      });
      for (const kind of TERM_KINDS)
        for (const id of lecture[kind]) {
          const list = this.byTerm.get(id);
          if (list) list.push(lecture);
          else this.byTerm.set(id, [lecture]);
        }
    }
    this.popular = catalogue.popular.flatMap((id) => this.byId.get(id) ?? []);
  }

  lecture = (id: number) => this.byId.get(id);
  talk = (videoId: string) => this.byTalk.get(videoId);
  term = (id: number) => this.termById.get(id);
  withTerm = (id: number): Lecture[] => this.byTerm.get(id) ?? [];

  /** Terms that have at least one lecture, biggest first. */
  terms(kind: TermKind): Term[] {
    return this.catalogue.terms[kind]
      .filter((t) => this.byTerm.has(t.id))
      .sort((a, b) => this.withTerm(b.id).length - this.withTerm(a.id).length || a.name.localeCompare(b.name));
  }

  termBySlug(kind: TermKind, slug: string): Term | undefined {
    return this.catalogue.terms[kind].find((t) => t.slug === slug);
  }

  speakerOf(lecture: Lecture): Term | undefined {
    return this.termById.get(lecture.speaker[0]);
  }

  names(lecture: Lecture, kind: TermKind): string[] {
    return lecture[kind].flatMap((id) => this.termById.get(id)?.name ?? []);
  }

  talkTitle(lecture: Lecture, index: number): string {
    const series = lecture.talks.length > 1 ? `${lecture.title} ${this.when(lecture)}` : '';
    return shortTalkTitle(lecture.talks[index].title, this.speakerOf(lecture)?.name ?? '', index, series);
  }

  /** "Rajab 2026", or whichever half is known. */
  when(lecture: Lecture): string {
    const year = this.names(lecture, 'yr')[0] ?? '';
    const season = this.names(lecture, 'season')[0] ?? '';
    return [season, year].filter(Boolean).join(' ');
  }

  private indexed(): Indexed[] {
    return (this.index ??= this.lectures.map((lecture) => ({
      lecture,
      head: searchKey(
        [lecture.title, ...(['speaker', 'season', 'topic', 'language', 'location', 'yr'] as const)
          .flatMap((k) => this.names(lecture, k))].join(' '),
      ),
      talks: lecture.talks.map((t) => searchKey(t.title)),
    })));
  }

  /**
   * Every word must match. Lectures match on their own details; talks match when
   * at least one word is only found in the talk's title.
   */
  search(query: string, limit = 60): { lectures: Lecture[]; talks: TalkHit[]; speakers: Term[] } {
    const terms = words(query);
    if (!terms.length) return { lectures: [], talks: [], speakers: [] };
    const starts = terms.map((w) => ' ' + w);
    const has = (key: string) => starts.every((s) => key.includes(s));
    const lectures: Lecture[] = [];
    const talks: TalkHit[] = [];
    for (const { lecture, head, talks: keys } of this.indexed()) {
      if (has(head)) {
        lectures.push(lecture);
        continue;
      }
      const missing = starts.filter((s) => !head.includes(s));
      keys.forEach((key, index) => {
        if (missing.every((s) => key.includes(s))) talks.push({ lecture, talk: lecture.talks[index], index });
      });
    }
    const speakers = this.terms('speaker').filter((t) => has(searchKey(t.name)));
    return { lectures: lectures.slice(0, limit), talks: talks.slice(0, limit), speakers: speakers.slice(0, 12) };
  }
}
