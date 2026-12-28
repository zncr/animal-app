/**
 * The same name is spelt many ways across the library ("Fatima", "Fatemah",
 * "Fatimiyya"). Search folds the common variants together so any spelling works.
 */
const VARIANTS: [RegExp, string][] = [
  [/^(sh[ae]?y?kh|sheik|shaikh|sheikh|shk|sh)$/, 'sheikh'],
  [/^(sayyed|sayyid|sayed|syed|saiyid|seyed|seyyed|sayid)$/, 'sayed'],
  [/^(maulana|moulana|mawlana|mowlana|molana|maulana)$/, 'maulana'],
  [/^(ramadh?an|ramzan|ramazan|ramdhan|ramadhaan)$/, 'ramadan'],
  [/^(muh?arr?[au]m|moharram|muharrum)$/, 'muharram'],
  [/^(fat[ei]m[ae]h?|faatima|fathima)$/, 'fatima'],
  [/^(fat[ei]m[iy]+y*ah?|fatimiya|fatemiyah)$/, 'fatimiyyah'],
  [/^(hus+[ae]i?y?n|hos+ein|husayn|hussayn)$/, 'hussain'],
  [/^(has+an)$/, 'hassan'],
  [/^(arb[ae]+i?n|arbaeen|arbain|arbayeen)$/, 'arbaeen'],
  [/^(shaa?ban|shabaan)$/, 'shaban'],
  [/^(zaina?b|zeinab|zaynab|zainab)$/, 'zaynab'],
  [/^(sakina|sukaina|sakinah|sukayna)$/, 'sakina'],
  [/^(quran|koran|quraan|quranic)$/, 'quran'],
  [/^(taf[sz]i?ee?r|tafsir|tafseer)$/, 'tafsir'],
  [/^(akhlaa?[qk])$/, 'akhlaq'],
  [/^(ghadir|ghadeer|gadeer)$/, 'ghadeer'],
  [/^(mah?di|mehdi)$/, 'mahdi'],
  [/^(jaff?[ae]r|jafar|jaafar)$/, 'jafar'],
  [/^(moham+[ae]d|muham+[ae]d|mohamed|mohammed)$/, 'muhammad'],
  [/^(kad?h?[ie]m|kazim|kadhim|kadhem)$/, 'kadhim'],
  [/^(ridh?[ah]*|reza|raza|rida)$/, 'ridha'],
  [/^(laylatul|lailatul|laylat|lailat)$/, 'laylatul'],
  [/^(qadr|qadar)$/, 'qadr'],
  [/^(maw?lid|milaad|milad|wiladat|wiladah)$/, 'birth'],
  [/^(mart[yi]r?dom|shahadat|shahada|shahadah|wafat)$/, 'martyrdom'],
  [/^(salaa?h?|salat|namaz)$/, 'salah'],
  [/^(hijaa?b)$/, 'hijab'],
];

const folded = new Map<string, string>();

function foldWord(word: string): string {
  let out = folded.get(word);
  if (out === undefined) {
    out = VARIANTS.find(([re]) => re.test(word))?.[1] ?? word;
    folded.set(word, out);
  }
  return out;
}

export function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’‘`ʿʾ´]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map(foldWord);
}

/** Space-padded so ` word` matches the start of any word. */
export function searchKey(text: string): string {
  return ' ' + words(text).join(' ') + ' ';
}

const HONORIFICS = new Set([
  'sheikh', 'sayed', 'maulana', 'dr', 'allama', 'ayatullah', 'hajj', 'haji', 'brother', 'sister',
  'zakira', 'zakera', 'aalima', 'mulla', 'hiwm', 'hujjatul', 'islam', 'prof', 'by', 'reciter', 'speaker', 'with', 'w', 'al', 'el',
]);

/**
 * Uploaders put the speaker's name in nearly every video title. The app already
 * shows the speaker, so drop any part of the title that is only their name. The
 * same goes for a leading part number, and for a part such as "Muharram 2026"
 * that only repeats the series.
 */
export function shortTalkTitle(title: string, speaker: string, index: number, series = ''): string {
  const name = new Set(words(speaker).filter((w) => !HONORIFICS.has(w)));
  const isSpeaker = (part: string) => {
    const rest = words(part).filter((w) => !HONORIFICS.has(w));
    if (rest.length === 0) return true;
    const hits = rest.filter((w) => name.has(w)).length;
    return hits > 0 && hits >= rest.length - 1 && rest.length <= name.size + 1;
  };
  const cleaned = title.replace(/^[\s🔴]*(live\s*[:\-–|]\s*)?/iu, '');
  const parts = cleaned
    .split(/\s*\|+\s*|\s+[-–—•]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const kept = parts
    .filter((p) => !isSpeaker(p))
    // "Birth of Imam Ali by Shaykh Nabil Awan"
    .map((p) => {
      const by = /^(.*\S)\s+by\s+(.+)$/i.exec(p);
      return by && isSpeaker(by[2]) ? by[1] : p;
    });
  const known = new Set(words(series));
  const fresh = kept.filter((p) => !words(p).every((w) => known.has(w)));
  const short = (fresh.length ? fresh : kept).join(' · ');
  const numbered = new RegExp(`^[[(]?0*${index + 1}\\s*[.):\\]]\\s*(?=.{3})`).exec(short);
  return short.slice(numbered?.[0].length ?? 0) || cleaned.trim() || `Part ${index + 1}`;
}
