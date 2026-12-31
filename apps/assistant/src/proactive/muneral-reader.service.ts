import { Injectable, Logger } from '@nestjs/common';

import type { IMuneraClient } from '../agents/munera/munera.client.js';
import type {
  MuneraTask,
  MuneraTaskQuery,
  MuneraTransition,
  TaskPageResult,
  TransitionPageResult,
} from '../agents/munera/munera.schemas.js';

import type { Count, DayNumbers, DayWindow, IWorkItemsReader } from './work-items.reader.js';

/** Muneral caps a page at 200. Asking for more is a 400. */
const MAX_PAGE = 200;

export interface MuneralReaderOptions {
  /** Narrows every read to one project. Unset ⇒ every project the credential may see. */
  projectId?: string;
}

interface Page<T> {
  items: readonly T[];
  total: number;
}

interface Rows<T> {
  items: T[];
  /** Every row of the source, each once, under one unchanged total. */
  complete: boolean;
  /** No row repeated and no total changed, so what was read has no gap. */
  gapless: boolean;
}

/**
 * The numbers of the daily messages, read from Muneral.
 *
 * «Завершено» comes from the status changes themselves
 * (`GET /tasks/digest/transitions`). A card row carries only `updatedAt`, so
 * counting finished rows edited today also counted cards finished long ago.
 *
 * A source that does not answer gives `known: false`; its cause goes to the log
 * and never into the message.
 */
@Injectable()
export class MuneralWorkItemsReader implements IWorkItemsReader {
  private readonly logger = new Logger(MuneralWorkItemsReader.name);

  constructor(
    private readonly client: IMuneraClient | null,
    private readonly options: MuneralReaderOptions = {},
  ) {}

  async readDay(window: DayWindow): Promise<DayNumbers> {
    const changes = await this.readTransitions(window);
    const usable = changes !== null && outcomesHold(changes) ? changes : null;
    if (changes && !usable) {
      this.logger.warn('muneral changes incomplete and not the newest ones: outcomes unknown');
    }
    const outcome = usable ? countOutcomes(usable.items) : null;
    const count = (value: number): Count =>
      usable ? { known: true, value, complete: usable.complete } : { known: false };

    return {
      finished: count(outcome?.finished ?? 0),
      returned: count(outcome?.returned ?? 0),
      created: await this.readCreated(window),
      inProgress: await this.readTotal('in_progress'),
      review: await this.readTotal('review'),
      finishedByProject: outcome?.finishedByProject ?? new Map(),
    };
  }

  private readTransitions(window: DayWindow): Promise<Rows<MuneraTransition> | null> {
    return this.readAll((client, offset) =>
      client.queryDigestTransitions({
        sinceInclusive: window.start.toISOString(),
        beforeExclusive: window.end.toISOString(),
        ...this.scope(),
        limit: MAX_PAGE,
        offset,
      }),
    );
  }

  /**
   * Muneral does not filter by creation. A card created inside the window was
   * also updated at or after its start, so that filter misses none; an upper
   * bound would lose the cards edited again since.
   *
   * Unlike the outcomes, this stays a lower bound however the read failed: a
   * card is created once, each row proves its own creation, and no row that is
   * missing can take that back. It can only add to the number.
   */
  private async readCreated(window: DayWindow): Promise<Count> {
    const rows = await this.readAll<MuneraTask>((client, offset) =>
      client.queryWorkspaceDigest({
        updatedSince: window.start.toISOString(),
        ...this.scope(),
        limit: MAX_PAGE,
        offset,
      }),
    );
    if (!rows) return { known: false };
    const created = rows.items.filter((task) => {
      const at = Date.parse(task.createdAt);
      return at >= window.start.getTime() && at < window.end.getTime();
    });
    return { known: true, value: created.length, complete: rows.complete };
  }

  private async readTotal(status: NonNullable<MuneraTaskQuery['status']>): Promise<Count> {
    const page = await this.readPage<MuneraTask>((client) =>
      client.queryWorkspaceDigest({ status, ...this.scope(), limit: 1 }),
    );
    return page ? { known: true, value: page.total, complete: true } : { known: false };
  }

  private scope(): { projectId?: string } {
    return this.options.projectId ? { projectId: this.options.projectId } : {};
  }

  /**
   * Every page, in the order of the source. Each page is a separate read, so a
   * changed total or a repeated row shows that rows moved between two reads and
   * others may have been passed over. The first missing page ends the reading:
   * nothing is read beyond a gap. `null` when not even the first page arrived.
   */
  private async readAll<T extends { id: string }>(
    ask: (client: IMuneraClient, offset: number) => Promise<TaskPageResult | TransitionPageResult>,
  ): Promise<Rows<T> | null> {
    const first = await this.readPage<T>((client) => ask(client, 0));
    if (!first) return null;
    const rows = new Map(first.items.map((row) => [row.id, row]));
    let gapless = rows.size === first.items.length;
    let offset = first.items.length;
    while (offset < first.total) {
      const at = offset;
      const page = await this.readPage<T>((client) => ask(client, at));
      if (!page) break;
      if (page.total !== first.total) gapless = false;
      if (page.items.length === 0) break;
      for (const row of page.items) {
        if (rows.has(row.id)) gapless = false;
        else rows.set(row.id, row);
      }
      offset += page.items.length;
    }
    const complete = gapless && rows.size === first.total;
    if (!complete) this.logger.warn(`muneral read incomplete: ${rows.size} of ${first.total} rows`);
    return { items: [...rows.values()], complete, gapless };
  }

  private async readPage<T>(
    ask: (client: IMuneraClient) => Promise<TaskPageResult | TransitionPageResult>,
  ): Promise<Page<T> | null> {
    if (!this.client) {
      this.logger.warn('muneral read skipped: no client');
      return null;
    }
    let result: TaskPageResult | TransitionPageResult;
    try {
      result = await ask(this.client);
    } catch (err) {
      // A malformed request is our bug, and it must still not read as a zero.
      this.logger.error(`muneral query threw: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
    if (result.kind === 'unavailable') {
      this.logger.warn(
        `muneral digest unavailable: reason=${result.reason} status=${result.statusCode ?? 'n/a'}` +
          ` code=${result.errorCode ?? 'n/a'} until=${result.grantUntil ?? 'n/a'}` +
          ` decision=${result.grantDecision ?? 'n/a'}`,
      );
      return null;
    }
    const page = result.page as unknown as Page<T>;
    if (
      !Number.isSafeInteger(page.total) ||
      page.total < 0 ||
      !Array.isArray(page.items) ||
      page.items.length > page.total
    ) {
      this.logger.warn('muneral digest answered without a usable total');
      return null;
    }
    if ('grant' in result.page && result.page.grant?.renewalDueAt) {
      const { renewalDueAt, until, decision } = result.page.grant;
      if (Date.now() >= Date.parse(renewalDueAt)) {
        this.logger.warn(`muneral digest grant RENEWAL DUE: decision=${decision} until=${until}`);
      }
    }
    return page;
  }
}

/**
 * May finished and returned be counted from these rows? With all of them, yes.
 * With a part, only when it is the newest part without a gap: then the last
 * change seen of a card is its last one, and the missing older rows can only
 * add cards. Otherwise a card finished and reopened later could count as
 * finished, and «не менее» would be untrue.
 */
function outcomesHold(changes: Rows<MuneraTransition>): boolean {
  if (changes.complete) return true;
  const newestFirst = changes.items.every(
    (row, i, all) =>
      i === 0 || Date.parse(row.transitionedAt) <= Date.parse(all[i - 1]!.transitionedAt),
  );
  return changes.gapless && newestFirst;
}

/**
 * One card counts once, by its last change of the day. Filing a finished card
 * away (`archived`) changes nothing about the work, so it is skipped.
 */
export function countOutcomes(changes: readonly MuneraTransition[]): {
  finished: number;
  returned: number;
  finishedByProject: Map<string, number>;
} {
  const cards = new Map<string, { last: MuneraTransition; leftDone: boolean }>();
  // Newest first; the stable sort keeps the source's order inside one millisecond.
  const newestFirst = [...changes].sort(
    (a, b) => Date.parse(b.transitionedAt) - Date.parse(a.transitionedAt),
  );
  for (const change of newestFirst) {
    const card = cards.get(change.taskId);
    if (card) card.leftDone ||= change.from === 'done';
    else if (change.to !== 'archived')
      cards.set(change.taskId, { last: change, leftDone: change.from === 'done' });
  }

  let finished = 0;
  let returned = 0;
  const finishedByProject = new Map<string, number>();
  for (const { last, leftDone } of cards.values()) {
    if (last.to === 'done') {
      finished += 1;
      finishedByProject.set(last.projectId, (finishedByProject.get(last.projectId) ?? 0) + 1);
    } else if (leftDone) returned += 1;
  }
  return { finished, returned, finishedByProject };
}
