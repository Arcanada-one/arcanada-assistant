import { describe, expect, it } from 'vitest';

import { wholeDay } from './day-window.js';
import { formatOwnerMessage } from './owner-message.js';
import type { Count, DayNumbers } from './work-items.reader.js';

const ZONE = 'Europe/Istanbul';
const n = (value: number, complete = true): Count => ({ known: true, value, complete });
const none: Count = { known: false };

function message(over: Partial<DayNumbers>, projectNames?: Record<string, string>): string {
  return formatOwnerMessage({
    heading: 'Итоги за',
    date: '2026-09-24',
    window: wholeDay('2026-09-24', ZONE),
    timeZone: ZONE,
    numbers: {
      finished: n(0),
      returned: n(0),
      created: n(0),
      inProgress: n(0),
      review: n(0),
      finishedByProject: new Map(),
      ...over,
    },
    ...(projectNames ? { projectNames } : {}),
  });
}

describe('formatOwnerMessage', () => {
  it('writes an ordinary day', () => {
    const text = message(
      {
        finished: n(14),
        returned: n(2),
        created: n(9),
        inProgress: n(3645),
        review: n(4),
        finishedByProject: new Map([
          ['a', 6],
          ['b', 5],
          ['c', 2],
          ['d', 1],
        ]),
      },
      { A: 'Альфа', b: 'Бета' },
    );
    expect(text).toBe(
      [
        'Итоги за 24 сентября, с 00:00 до 24:00 (Стамбул).',
        '',
        'Задач завершено: 14',
        'Возвращено в работу: 2',
        'Новых задач: 9',
        'Сейчас в работе: 3\u00a0645',
        'На проверке: 4',
        '',
        'По направлениям: Альфа 6, Бета 5, Другие направления 3.',
        '',
        'Пока не измеряем: работу агентов, токены, активное время, результаты для бизнеса.',
      ].join('\n'),
    );
  });

  it('writes a measured zero as zero and leaves the empty list out', () => {
    const text = message({});
    expect(text).toContain('Задач завершено: 0');
    expect(text).not.toContain('По направлениям');
    expect(text).not.toContain('еизвестно');
  });

  it('writes a lower bound, and never «не менее 0»', () => {
    const text = message({ finished: n(1200, false), returned: n(0, false) });
    expect(text).toContain('Задач завершено: не менее 1\u00a0200');
    expect(text).toContain('Возвращено в работу: неизвестно');
  });

  it('says that nothing is known when no source answered', () => {
    const text = message({
      finished: none,
      returned: none,
      created: none,
      inProgress: none,
      review: none,
    });
    expect(text).toContain('Не удалось получить данные о работе за этот период.');
    expect(text).not.toContain('завершено');
  });

  it.each([
    'x'.repeat(41),
    'a\nb',
    '*Альфа*',
    'https://example.invalid/?t=1',
    'someone@example.invalid',
    '',
  ])('treats the unreadable configured name %j as not configured', (name) => {
    const text = message({ finished: n(1), finishedByProject: new Map([['a', 1]]) }, { a: name });
    expect(text).toContain('По направлениям: Другие направления 1.');
  });

  it('adds up two projects that carry one name', () => {
    const finishedByProject = new Map([
      ['a', 1],
      ['b', 2],
    ]);
    const text = message({ finished: n(3), finishedByProject }, { a: 'Альфа', b: 'Альфа' });
    expect(text).toContain('По направлениям: Альфа 3.');
  });
});
