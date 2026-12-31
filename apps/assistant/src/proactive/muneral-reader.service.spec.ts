import { describe, expect, it } from 'vitest';

import { MuneraClient, type IMuneraClient } from '../agents/munera/munera.client.js';
import { UnconfiguredMuneraClient } from '../agents/munera/munera-unconfigured.client.js';
import type { MuneraTransition, TransitionPageResult } from '../agents/munera/munera.schemas.js';

import {
  PROJECT_A,
  fakeId,
  fakeMuneralFetch,
  fakeTask,
  type FakeMuneral,
} from './__fixtures__/muneral-server.fixture.js';
import { wholeDay } from './day-window.js';
import { MuneralWorkItemsReader, countOutcomes } from './muneral-reader.service.js';
import type { DayNumbers } from './work-items.reader.js';

const DAY = wholeDay('2026-09-24', 'Europe/Istanbul');

function clientOf(state: FakeMuneral): MuneraClient {
  return new MuneraClient({
    baseUrl: 'https://tasks.example.invalid',
    apiToken: 'synthetic',
    fetchImpl: fakeMuneralFetch(state),
    retry: { maxAttempts: 0, baseDelayMs: 1 },
  });
}

function change(from: string, to: string, hour: number, task = 1): MuneraTransition {
  return {
    id: fakeId(1000 + task * 100 + hour),
    taskId: fakeId(task),
    projectId: PROJECT_A,
    from,
    to,
    transitionedAt: `2026-09-24T${String(hour).padStart(2, '0')}:00:00.000Z`,
  };
}

describe('countOutcomes', () => {
  const outcome = (...changes: MuneraTransition[]) => {
    const { finished, returned } = countOutcomes(changes);
    return { finished, returned };
  };

  it('does not depend on the order of the rows', () => {
    const rows = [change('review', 'done', 8), change('done', 'in_progress', 9)];
    expect(outcome(...rows)).toEqual({ finished: 0, returned: 1 });
    expect(outcome(...rows.reverse())).toEqual({ finished: 0, returned: 1 });
  });

  it('keeps a returned card returned when it moves on without being finished', () => {
    expect(outcome(change('done', 'in_progress', 8), change('in_progress', 'review', 9))).toEqual({
      finished: 0,
      returned: 1,
    });
  });

  it('looks through the archive', () => {
    expect(outcome(change('review', 'done', 8), change('done', 'archived', 9))).toEqual({
      finished: 1,
      returned: 0,
    });
    expect(outcome(change('done', 'archived', 9))).toEqual({ finished: 0, returned: 0 });
    expect(outcome(change('done', 'archived', 8), change('archived', 'todo', 9))).toEqual({
      finished: 0,
      returned: 1,
    });
  });

  it('counts neither for work that only moved', () => {
    expect(outcome(change('todo', 'in_progress', 8), change('review', 'cancelled', 8, 2))).toEqual({
      finished: 0,
      returned: 0,
    });
  });
});

describe('MuneralWorkItemsReader', () => {
  it('follows every page', async () => {
    const tasks = Array.from({ length: 450 }, (_, i) =>
      fakeTask(i + 1, { status: 'done', updatedAt: '2026-09-24T10:00:00.000Z' }),
    );
    const requests: string[] = [];
    const numbers = await new MuneralWorkItemsReader(
      clientOf({
        tasks,
        transitions: tasks.map((t) => ({
          taskId: t.id,
          from: 'review',
          to: 'done',
          at: '2026-09-24T10:00:00.000Z',
        })),
        requests,
      }),
    ).readDay(DAY);
    expect(numbers.finished).toEqual({ known: true, value: 450, complete: true });
    expect(numbers.finishedByProject.get(PROJECT_A)).toBe(450);
    expect(requests.filter((r) => r.includes('/transitions'))).toHaveLength(3);
  });

  it('asks four times on an ordinary day, however many cards wait', async () => {
    const requests: string[] = [];
    await new MuneralWorkItemsReader(
      clientOf({
        tasks: Array.from({ length: 3645 }, (_, i) => fakeTask(i + 1)),
        transitions: [],
        requests,
      }),
    ).readDay(DAY);
    expect(requests).toHaveLength(4);
  });

  it('counts a card created that day and edited since', async () => {
    const numbers = await new MuneralWorkItemsReader(
      clientOf({
        tasks: [
          fakeTask(1, { createdAt: '2026-09-24T10:00:00Z', updatedAt: '2026-09-25T04:00:00Z' }),
          fakeTask(2, { createdAt: '2026-09-25T04:00:00Z', updatedAt: '2026-09-25T04:00:00Z' }),
        ],
        transitions: [],
      }),
    ).readDay(DAY);
    expect(numbers.created).toEqual({ known: true, value: 1, complete: true });
  });

  it('calls a total that changed between pages a lower bound', async () => {
    const tasks = Array.from({ length: 201 }, (_, i) =>
      fakeTask(i + 1, { createdAt: '2026-09-24T10:00:00Z', updatedAt: '2026-09-24T10:00:00Z' }),
    );
    const client = clientOf({ tasks, transitions: [] });
    const original = client.queryWorkspaceDigest.bind(client);
    client.queryWorkspaceDigest = async (query) => {
      const result = await original(query);
      if (result.kind === 'ok' && (query.offset ?? 0) > 0) result.page.total += 1;
      return result;
    };
    const { created } = await new MuneralWorkItemsReader(client).readDay(DAY);
    expect(created).toEqual({ known: true, value: 201, complete: false });
  });

  describe('when the changes did not all arrive', () => {
    // 450 cards finished one after another; the last page holds 50.
    const tasks = Array.from({ length: 450 }, (_, i) => fakeTask(i + 1, { status: 'done' }));
    const transitions = tasks.map((t, i) => ({
      taskId: t.id,
      from: 'review',
      to: 'done',
      at: new Date(Date.parse('2026-09-24T10:00:00.000Z') - i * 1000).toISOString(),
    }));
    type Page = Extract<TransitionPageResult, { kind: 'ok' }>['page'];
    const readWith = async (change: (page: Page, offset: number) => Page | null) => {
      const client = clientOf({ tasks, transitions });
      const original = client.queryDigestTransitions.bind(client);
      const offsets: number[] = [];
      client.queryDigestTransitions = async (query) => {
        const result = await original(query);
        offsets.push(query.offset ?? 0);
        if (result.kind !== 'ok') return result;
        const page = change(result.page, query.offset ?? 0);
        return page ? { kind: 'ok', page } : { kind: 'unavailable', reason: 'synthetic' };
      };
      return { numbers: await new MuneralWorkItemsReader(client).readDay(DAY), offsets };
    };
    const expectUnknown = (numbers: DayNumbers) => {
      expect(numbers.finished).toEqual({ known: false });
      expect(numbers.returned).toEqual({ known: false });
      expect(numbers.finishedByProject.size).toBe(0);
    };

    it('gives a lower bound when the newest rows came and the end broke off', async () => {
      const { numbers } = await readWith((page, offset) => (offset < 400 ? page : null));
      expect(numbers.finished).toEqual({ known: true, value: 400, complete: false });
      expect(numbers.finishedByProject.get(PROJECT_A)).toBe(400);
    });

    it('stops at the first missing page instead of reading past a gap', async () => {
      const { numbers, offsets } = await readWith((page, offset) => (offset === 200 ? null : page));
      expect(offsets).toEqual([0, 200]);
      expect(numbers.finished).toEqual({ known: true, value: 200, complete: false });
    });

    it('knows nothing when the rows did not come newest first', async () => {
      const inside = await readWith((page, offset) =>
        offset < 400 ? { ...page, items: [...page.items].reverse() } : null,
      );
      expectUnknown(inside.numbers);
      // Each page is in order, but the second is newer than the first.
      const between = await readWith((page, offset) =>
        offset < 400
          ? {
              ...page,
              items: page.items.map((row) => ({
                ...row,
                transitionedAt: offset === 0 ? '2026-09-24T08:00:00.000Z' : row.transitionedAt,
              })),
            }
          : null,
      );
      expectUnknown(between.numbers);
    });

    it('knows nothing when a row came twice, so another one is missing', async () => {
      const { numbers } = await readWith((page, offset) =>
        offset === 200 ? { ...page, items: [page.items[0]!, ...page.items.slice(0, -1)] } : page,
      );
      expectUnknown(numbers);
    });

    it('knows nothing when the total changed between pages', async () => {
      const more = await readWith((page, offset) =>
        offset > 0 ? { ...page, total: page.total + 1 } : page,
      );
      expectUnknown(more.numbers);
      const emptied = await readWith((page, offset) =>
        offset > 0 ? { items: [], total: 0 } : page,
      );
      expectUnknown(emptied.numbers);
    });
  });

  it('narrows every read to the configured project', async () => {
    const requests: string[] = [];
    await new MuneralWorkItemsReader(clientOf({ tasks: [], transitions: [], requests }), {
      projectId: PROJECT_A,
    }).readDay(DAY);
    expect(requests.every((r) => r.includes(`projectId=${PROJECT_A}`))).toBe(true);
  });

  it.each<[string, IMuneraClient | null]>([
    ['no client', null],
    ['no key', new UnconfiguredMuneraClient()],
    [
      'a client that throws',
      {
        queryWorkspaceDigest: () => Promise.reject(new Error('x')),
        queryDigestTransitions: () => Promise.reject(new Error('x')),
      } as unknown as IMuneraClient,
    ],
    [
      'an answer without a total',
      {
        queryWorkspaceDigest: () => Promise.resolve({ kind: 'ok', page: { items: [] } }),
        queryDigestTransitions: () => Promise.resolve({ kind: 'ok', page: { items: [] } }),
      } as unknown as IMuneraClient,
    ],
  ])('knows nothing with %s, and says so', async (_name, client) => {
    const numbers = await new MuneralWorkItemsReader(client).readDay(DAY);
    const { finishedByProject, ...counts } = numbers;
    expect(finishedByProject.size).toBe(0);
    expect(Object.values(counts)).toEqual(Array.from({ length: 5 }, () => ({ known: false })));
  });
});
