import { daysUntil, HIJRI_MONTHS, HIJRI_MONTHS_ARABIC } from './hijri.ts';
import type { HijriDate } from './hijri.ts';
import type { Library } from './library.ts';
import { searchKey } from './text.ts';
import type { Lecture } from './types.ts';

export type Occasion = {
  month: number;
  day: number;
  title: string;
  /** Lectures whose title contains every phrase of any one group belong to this day. */
  about: string[][];
};

const o = (month: number, day: number, title: string, ...about: string[][]): Occasion => ({ month, day, title, about });

/** Dates as commonly observed in the Shia calendar. Day 30 means the last day of the month. */
export const OCCASIONS: Occasion[] = [
  o(1, 10, 'Day of Ashura', ['ashura']),
  o(1, 25, 'Martyrdom of Imam Sajjad (as)', ['martyrdom', 'sajjad']),
  o(2, 7, 'Birth of Imam Musa al-Kadhim (as)', ['birth', 'kadhim']),
  o(2, 20, 'Arbaeen', ['arbaeen']),
  o(2, 28, 'Passing of Prophet Muhammad (saw) and martyrdom of Imam Hasan (as)', ['prophet muhammad', 'martyrdom'], ['martyrdom', 'imam hassan as ']),
  o(2, 30, 'Martyrdom of Imam Ridha (as)', ['martyrdom', 'ridha']),
  o(3, 8, 'Martyrdom of Imam Hasan al-Askari (as)', ['martyrdom', 'askari']),
  o(3, 17, 'Birth of Prophet Muhammad (saw) and Imam Sadiq (as)', ['birth', 'prophet'], ['birth', 'imam sadiq']),
  o(4, 8, 'Birth of Imam Hasan al-Askari (as)', ['birth', 'askari']),
  o(5, 5, 'Birth of Sayyida Zaynab (as)', ['birth', 'zaynab']),
  o(5, 13, 'Martyrdom of Sayyida Fatima (as), first narration', ['martyrdom', 'fatima'], ['fatimiyyah']),
  o(6, 3, 'Martyrdom of Sayyida Fatima (as), second narration', ['martyrdom', 'fatima'], ['fatimiyyah']),
  o(6, 13, 'Passing of Umm al-Baneen (as)', ['baneen']),
  o(6, 20, 'Birth of Sayyida Fatima (as)', ['birth', 'fatima']),
  o(7, 1, 'Birth of Imam Muhammad al-Baqir (as)', ['birth', 'baqir']),
  o(7, 3, 'Martyrdom of Imam Ali al-Hadi (as)', ['martyrdom', 'hadi'], ['death', 'hadi']),
  o(7, 10, 'Birth of Imam Muhammad al-Jawad (as)', ['birth', 'jawad']),
  o(7, 13, 'Birth of Imam Ali (as)', ['birth', 'imam ali as ']),
  o(7, 15, 'Passing of Sayyida Zaynab (as)', ['death', 'zaynab'], ['martyrdom', 'zaynab']),
  o(7, 25, 'Martyrdom of Imam Musa al-Kadhim (as)', ['martyrdom', 'kadhim']),
  o(7, 27, "Mab'ath", ['mabath'], ['mabbath'], ['meraj']),
  o(8, 3, 'Birth of Imam Husayn (as)', ['birth', 'hussain']),
  o(8, 4, 'Birth of Abbas ibn Ali (as)', ['birth', 'abbas'], ['al abbas']),
  o(8, 5, 'Birth of Imam Sajjad (as)', ['birth', 'sajjad']),
  o(8, 15, 'Birth of Imam Mahdi (aj)', ['birth', 'mahdi']),
  o(9, 15, 'Birth of Imam Hasan (as)', ['birth', 'imam hassan as ']),
  o(9, 19, 'Night of the strike on Imam Ali (as)', ['strike', 'imam ali']),
  o(9, 21, 'Martyrdom of Imam Ali (as)', ['martyrdom', 'imam ali as ']),
  o(9, 23, 'Laylat al-Qadr', ['qadr']),
  o(10, 1, 'Eid al-Fitr', ['eid', 'fitr']),
  o(10, 25, "Martyrdom of Imam Ja'far al-Sadiq (as)", ['martyrdom', 'sadiq']),
  o(11, 11, 'Birth of Imam Ridha (as)', ['birth', 'ridha']),
  o(11, 30, 'Martyrdom of Imam Muhammad al-Jawad (as)', ['martyrdom', 'jawad']),
  o(12, 7, 'Martyrdom of Imam Muhammad al-Baqir (as)', ['martyrdom', 'baqir']),
  o(12, 9, 'Day of Arafah', ['arafa'], ['arafah']),
  o(12, 10, 'Eid al-Adha', ['eid', 'adha']),
  o(12, 15, 'Birth of Imam Ali al-Hadi (as)', ['birth', 'hadi']),
  o(12, 18, 'Eid al-Ghadeer', ['ghadeer']),
  o(12, 24, 'Eid al-Mubahala', ['mubahala'], ['mubahila']),
];

export type Upcoming = Occasion & { inDays: number };

export function upcoming(today: HijriDate, count: number): Upcoming[] {
  return OCCASIONS.map((occasion) => ({ ...occasion, inDays: daysUntil(today, occasion.month, occasion.day) }))
    .sort((a, b) => a.inDays - b.inDays)
    .slice(0, count);
}

export function occasionLectures(library: Library, occasion: Occasion): Lecture[] {
  return library.lectures.filter((lecture) => {
    const key = searchKey(lecture.title);
    return occasion.about.some((group) => group.every((phrase) => key.includes(` ${phrase}`)));
  });
}

export function whenLabel(inDays: number): string {
  if (inDays === 0) return 'Today';
  if (inDays === 1) return 'Tomorrow';
  return `In ${inDays} days`;
}

export type Season = { slug: string | null; name: string; arabic: string };

/** Which of the website's seasons today falls in. Months without one have a null slug. */
export function seasonFor({ month, day }: HijriDate): Season {
  const plain = { name: HIJRI_MONTHS[month - 1], arabic: HIJRI_MONTHS_ARABIC[month - 1] };
  if (month === 1) return { ...plain, slug: 'muharram' };
  if (month === 2) return day <= 20 ? { slug: 'arbaeen', name: 'Arbaeen', arabic: 'الأربعين' } : { ...plain, slug: 'safar' };
  if ((month === 5 && day >= 10) || (month === 6 && day <= 5)) return { slug: 'fatimiyyah', name: 'Fatimiyyah', arabic: 'الفاطمية' };
  if (month === 7) return { ...plain, slug: 'rajab' };
  if (month === 8) return { ...plain, slug: 'shaban' };
  if (month === 9) return { ...plain, slug: 'ramadan' };
  if (month === 12 && day >= 11 && day <= 24) return { slug: 'eid-al-ghadeer', name: 'Eid al-Ghadeer', arabic: 'الغدير' };
  return { ...plain, slug: null };
}
