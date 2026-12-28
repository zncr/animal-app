import { File, Paths } from 'expo-file-system';

import type { Catalogue } from '@/data/types';

// A file, because Android caps AsyncStorage entries at about 2 MB.
const file = () => new File(Paths.document, 'catalogue.json');

export async function readCatalogue(): Promise<Catalogue | null> {
  const f = file();
  return f.exists ? (JSON.parse(await f.text()) as Catalogue) : null;
}

export function writeCatalogue(catalogue: Catalogue): void {
  file().write(JSON.stringify(catalogue));
}
