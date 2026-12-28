export type TermKind =
  | 'speaker'
  | 'season'
  | 'topic'
  | 'language'
  | 'location'
  | 'yr'
  | 't';

export const TERM_KINDS: TermKind[] = ['speaker', 'season', 'topic', 'language', 'location', 'yr', 't'];

export type Term = {
  id: number;
  name: string;
  slug: string;
  count: number;
  photo?: string;
};

/** One video inside a lecture page. A series page holds many of these. */
export type Talk = {
  /** YouTube video id. */
  id: string;
  title: string;
  /** Seconds into the video where the lecture begins. */
  start?: number;
  /** The site's own recording, when one has been added in WordPress. */
  audio?: string;
};

export type Lecture = {
  id: number;
  slug: string;
  title: string;
  date: string;
  talks: Talk[];
} & Record<TermKind, number[]>;

export type Catalogue = {
  syncedAt: string;
  lectures: Lecture[];
  terms: Record<TermKind, Term[]>;
  /** Lecture ids, most viewed first. */
  popular: number[];
};
