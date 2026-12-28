export type HijriDate = { year: number; month: number; day: number };

/**
 * Month lengths from the Umm al-Qura calendar, one row per year from 1447 and
 * one digit per month: 1 is a 30-day month, 0 is 29. Local moon sighting can
 * differ by a day, which is what the adjustment in Settings is for.
 */
const FIRST_YEAR = 1447;
const FIRST_DAY = Date.UTC(2025, 5, 26) / 86_400_000;
const LENGTHS = [
  '101110101010', '010110110101', '001010110110', '101001010110', '111001001101',
  '101100100101', '101101010010', '101101101010', '010110101101', '001010101110',
  '100100101111', '010010010111', '011001001011', '011010100101', '011010101100',
];

export const HIJRI_MONTHS = [
  'Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Thani',
  'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qa'dah", 'Dhu al-Hijjah',
];

export const HIJRI_MONTHS_ARABIC = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الثاني', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة',
];

export function monthLength(year: number, month: number): number {
  const row = LENGTHS[year - FIRST_YEAR];
  if (row) return row[month - 1] === '1' ? 30 : 29;
  // Outside the table: the standard arithmetic calendar.
  if (month === 12) return (11 * year + 14) % 30 < 11 ? 30 : 29;
  return month % 2 ? 30 : 29;
}

/** The Hijri date for the phone's local calendar day, shifted by `offset` days. */
export function toHijri(date: Date, offset = 0): HijriDate {
  let left = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000 + offset - FIRST_DAY;
  let year = FIRST_YEAR;
  let month = 1;
  while (left < 0) {
    if (--month === 0) {
      month = 12;
      year--;
    }
    left += monthLength(year, month);
  }
  while (left >= monthLength(year, month)) {
    left -= monthLength(year, month);
    if (++month === 13) {
      month = 1;
      year++;
    }
  }
  return { year, month, day: left + 1 };
}

export function daysUntil(from: HijriDate, month: number, day: number): number {
  let { year, month: m } = from;
  let days = -from.day;
  while (m !== month || days + Math.min(day, monthLength(year, m)) < 0) {
    days += monthLength(year, m);
    if (++m === 13) {
      m = 1;
      year++;
    }
  }
  return days + Math.min(day, monthLength(year, m));
}
