import type { Catalogue, Lecture, Term, TermKind } from './types.ts';

export function mergeCatalogue(
  old: Catalogue,
  update: { syncedAt: string; changed: Lecture[]; terms: Record<TermKind, Term[]>; keep?: Set<number>; popular?: number[] },
): Catalogue {
  const lectures = new Map(old.lectures.map((l) => [l.id, l]));
  for (const l of update.changed) lectures.set(l.id, l);
  if (update.keep) for (const id of lectures.keys()) if (!update.keep.has(id)) lectures.delete(id);
  const photos = new Map(old.terms.speaker.map((s) => [s.id, s.photo]));
  return {
    syncedAt: update.syncedAt,
    lectures: [...lectures.values()],
    terms: {
      ...update.terms,
      // The website only lists photos once the plugin is installed.
      speaker: update.terms.speaker.map((s) => (s.photo || !photos.get(s.id) ? s : { ...s, photo: photos.get(s.id) })),
    },
    popular: update.popular?.length ? update.popular : old.popular,
  };
}
