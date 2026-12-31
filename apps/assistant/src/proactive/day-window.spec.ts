import { describe, expect, it } from 'vitest';

import { dayUntilNow, shiftDate, wholeDay, zonedStartOfDay } from './day-window.js';

const iso = (w: { start: Date; end: Date }) => [w.start.toISOString(), w.end.toISOString()];

describe('day windows', () => {
  it('computes midnight in the given zone, not in UTC', () => {
    expect(zonedStartOfDay('2026-09-24', 'Europe/Istanbul').toISOString()).toBe(
      '2026-09-23T21:00:00.000Z',
    );
    expect(() => zonedStartOfDay('not-a-date', 'UTC')).toThrow(/invalid date/);
  });

  it('uses the next local midnight across DST changes', () => {
    expect(iso(wholeDay('2026-03-29', 'Europe/Berlin'))).toEqual([
      '2026-03-28T23:00:00.000Z',
      '2026-03-29T22:00:00.000Z',
    ]);
    expect(iso(wholeDay('2026-10-25', 'Europe/Berlin'))).toEqual([
      '2026-10-24T22:00:00.000Z',
      '2026-10-25T23:00:00.000Z',
    ]);
  });

  it('ends today at the current minute and a past day at its midnight', () => {
    const now = new Date('2026-09-24T18:00:59.999Z');
    expect(iso(dayUntilNow('2026-09-24', 'Europe/Istanbul', now))[1]).toBe(
      '2026-09-24T18:00:00.000Z',
    );
    expect(iso(dayUntilNow('2026-09-23', 'Europe/Istanbul', now))[1]).toBe(
      '2026-09-23T21:00:00.000Z',
    );
  });

  it('never answers an empty window in the first minute of the day', () => {
    const { start, end } = dayUntilNow(
      '2026-09-24',
      'Europe/Istanbul',
      new Date('2026-09-23T21:00:30.000Z'),
    );
    expect(end.getTime()).toBeGreaterThan(start.getTime());
  });

  it('steps over the end of a month and a year', () => {
    expect(shiftDate('2027-01-01', -1)).toBe('2026-12-31');
    expect(() => shiftDate('x', 1)).toThrow(/invalid date/);
  });
});
