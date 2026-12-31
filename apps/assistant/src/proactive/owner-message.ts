import { zonedStartOfDay, shiftDate } from './day-window.js';
import type { Count, DayNumbers, DayWindow } from './work-items.reader.js';

/**
 * The daily message of the owner: numbers and configured project names, nothing
 * else. Titles, ids, error texts and any other text from outside have no way in,
 * because this function does not receive them. Pure, no I/O.
 */
export const OTHER_PROJECTS = 'Другие направления';
/**
 * Names listed one by one; the shares of the rest are added to «Другие
 * направления». With names of at most 40 characters this also bounds the whole
 * message far below the 3,500 characters allowed, so nothing is ever cut.
 */
const MAX_LISTED_PROJECTS = 20;
const READABLE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&+'()-]{0,39}$/u;

export interface OwnerMessageInput {
  heading: string;
  /** Local date of the reported day, `YYYY-MM-DD`. */
  date: string;
  window: DayWindow;
  timeZone: string;
  numbers: DayNumbers;
  projectNames?: Readonly<Record<string, string>>;
}

export function formatOwnerMessage(input: OwnerMessageInput): string {
  const { numbers } = input;
  const lines = [`${input.heading} ${period(input)}.`, ''];
  const counts = [
    numbers.finished,
    numbers.returned,
    numbers.created,
    numbers.inProgress,
    numbers.review,
  ];

  if (counts.every((c) => show(c) === UNKNOWN)) {
    lines.push(
      'Не удалось получить данные о работе за этот период. Это не означает, что задач не выполнено.',
    );
  } else {
    lines.push(
      `Задач завершено: ${show(numbers.finished)}`,
      `Возвращено в работу: ${show(numbers.returned)}`,
      `Новых задач: ${show(numbers.created)}`,
      `Сейчас в работе: ${show(numbers.inProgress)}`,
      `На проверке: ${show(numbers.review)}`,
    );
    const shares = projectShares(numbers.finishedByProject, input.projectNames ?? {});
    if (shares.length > 0) lines.push('', `По направлениям: ${shares.join(', ')}.`);
    if (counts.some((c) => show(c) === UNKNOWN)) {
      lines.push(
        '',
        '«Неизвестно» значит, что сведения получить не удалось, а не что работы не было.',
      );
    }
  }

  lines.push(
    '',
    'Пока не измеряем: работу агентов, токены, активное время, результаты для бизнеса.',
  );
  return lines.join('\n');
}

const UNKNOWN = 'неизвестно';

function show(count: Count): string {
  if (!count.known) return UNKNOWN;
  if (count.complete) return digits(count.value);
  // «Не менее 0» would say nothing and read like a zero.
  return count.value > 0 ? `не менее ${digits(count.value)}` : UNKNOWN;
}

/** 3645 → «3 645», with a space that does not break the line. */
function digits(value: number): string {
  return new Intl.NumberFormat('ru-RU', { useGrouping: 'always' })
    .format(value)
    .replace(/\s/g, '\u00a0');
}

function projectShares(
  finished: ReadonlyMap<string, number>,
  configured: Readonly<Record<string, string>>,
): string[] {
  const names = new Map(
    Object.entries(configured)
      .map(([id, name]) => [id.toLowerCase(), name.trim()] as const)
      .filter(([, name]) => READABLE_NAME.test(name)),
  );
  const byName = new Map<string, number>();
  let other = 0;
  for (const [projectId, count] of finished) {
    const name = names.get(projectId.toLowerCase());
    if (name === undefined || name === OTHER_PROJECTS) other += count;
    else byName.set(name, (byName.get(name) ?? 0) + count);
  }
  const ranked = [...byName].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'ru'));
  for (const [, count] of ranked.slice(MAX_LISTED_PROJECTS)) other += count;
  const shares = ranked
    .slice(0, MAX_LISTED_PROJECTS)
    .map(([name, count]) => `${name} ${digits(count)}`);
  if (other > 0) shares.push(`${OTHER_PROJECTS} ${digits(other)}`);
  return shares;
}

function period({ date, window, timeZone }: OwnerMessageInput): string {
  const day = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${date}T00:00:00Z`));
  const whole = window.end >= zonedStartOfDay(shiftDate(date, 1), timeZone);
  const until = whole
    ? '24:00'
    : new Intl.DateTimeFormat('ru-RU', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(window.end);
  return `${day}, с 00:00 до ${until} (Стамбул)`;
}
