import type { Catalogue } from '@/data/types';

// The web build is only a preview: it starts from the bundled copy each time.
export async function readCatalogue(): Promise<Catalogue | null> {
  return null;
}

export function writeCatalogue(_: Catalogue): void {}
