export function localDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (getTodayString(date) !== value) throw new Error('无效日期');
  return date;
}

export function getTodayString(d = new Date()): string {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

export function shiftDate(value: string, days: number): string {
  const date = localDate(value);
  date.setDate(date.getDate() + days);
  return getTodayString(date);
}

export function untilMidnight(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

export function formatDateChinese(value: string): string {
  const d = localDate(value);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 星期${'日一二三四五六'[d.getDay()]}`;
}

export function mondayOf(today: string, weeksAgo = 0) {
  const d = localDate(today);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * weeksAgo);
  return getTodayString(d);
}

export function weekDates(today: string): string[] {
  const index = (localDate(today).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDate(today, i - index));
}

export function clockTime(date = new Date()) {
  return [date.getHours(), date.getMinutes()].map((v) => String(v).padStart(2, '0')).join(':');
}

export function monthDates(value: string) {
  const date = localDate(value);
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return Array.from({ length }, (_, i) => value.slice(0, 8) + String(i + 1).padStart(2, '0'));
}
