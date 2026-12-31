import type { DayWindow } from './work-items.reader.js';

function zoneOffsetMs(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

export function shiftDate(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(at.getTime())) throw new Error(`invalid date: ${date}`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

export function zonedStartOfDay(date: string, timeZone: string): Date {
  const naive = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(naive.getTime())) throw new Error(`invalid date: ${date}`);
  const firstGuess = new Date(naive.getTime() - zoneOffsetMs(naive, timeZone));
  // One correction pass: the offset that applies at the corrected instant may
  // differ from the offset at the guess across a DST boundary.
  return new Date(naive.getTime() - zoneOffsetMs(firstGuess, timeZone));
}

/** The whole local day `date`, 00:00 to 24:00. */
export function wholeDay(date: string, timeZone: string): DayWindow {
  return {
    start: zonedStartOfDay(date, timeZone),
    end: zonedStartOfDay(shiftDate(date, 1), timeZone),
  };
}

/**
 * The local day `date` up to the current minute, or whole when it is over. The
 * fixed end keeps the pages of one read consistent and equals the time printed
 * in the message.
 */
export function dayUntilNow(date: string, timeZone: string, now: Date): DayWindow {
  const day = wholeDay(date, timeZone);
  const minute = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  return minute > day.start && minute < day.end ? { start: day.start, end: minute } : day;
}
