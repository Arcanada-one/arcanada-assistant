/**
 * A synthetic Muneral that answers over `fetch`, so a test runs the real
 * client, the real reader and the real message. It applies the filters, the
 * half-open windows, the ordering and the paging of the two routes the daily
 * messages read. Every id, title and project in it is invented.
 */
export interface FakeTask {
  id: string;
  projectId: string;
  title: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
}

export interface FakeTransition {
  taskId: string;
  from: string;
  to: string;
  at: string;
}

export interface FakeMuneral {
  tasks: FakeTask[];
  transitions: FakeTransition[];
  /** Answers instead of the board when it returns a status. */
  refuse?: (url: URL) => number | undefined;
  /** Moves every later page of changes, as rows arriving between two reads would. */
  shiftLaterPages?: number;
  /** Every request, in order. */
  requests?: string[];
}

export function fakeId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

export const PROJECT_A = fakeId(900_001);
export const PROJECT_B = fakeId(900_002);
export const PROJECT_UNLISTED = fakeId(900_003);

export function fakeTask(n: number, over: Partial<FakeTask> = {}): FakeTask {
  return {
    id: fakeId(n),
    projectId: PROJECT_A,
    title: `DEMO-${n} — synthetic card`,
    status: 'todo',
    priority: 'high',
    createdAt: '2026-09-01T09:00:00.000Z',
    updatedAt: '2026-09-01T09:00:00.000Z',
    ...over,
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function fakeMuneralFetch(state: FakeMuneral): typeof fetch {
  const answer = (input: string): Response => {
    const url = new URL(input);
    state.requests?.push(`${url.pathname}${url.search}`);
    const refused = state.refuse?.(url);
    if (refused !== undefined) return json(refused, { statusCode: refused, message: 'refused' });

    const q = url.searchParams;
    const limit = Number(q.get('limit') ?? 50);
    const offset = Number(q.get('offset') ?? 0);
    const within = (at: string, since: string | null, before: string | null): boolean =>
      (since === null || Date.parse(at) >= Date.parse(since)) &&
      (before === null || Date.parse(at) < Date.parse(before));

    if (url.pathname.endsWith('/tasks/digest/transitions')) {
      const rows = state.transitions
        .map((t, i) => ({ ...t, id: fakeId(500_000 + i) }))
        .filter((t) => within(t.at, q.get('sinceInclusive'), q.get('beforeExclusive')))
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      const from = offset > 0 ? offset + (state.shiftLaterPages ?? 0) : 0;
      const items = rows.slice(from, from + limit).map((t) => {
        const task = state.tasks.find((row) => row.id === t.taskId)!;
        return {
          id: t.id,
          taskId: t.taskId,
          projectId: task.projectId,
          title: task.title,
          status: task.status,
          from: t.from,
          to: t.to,
          transitionedAt: t.at,
        };
      });
      return json(200, { items, total: rows.length, limit, offset });
    }

    if (url.pathname.endsWith('/tasks/digest')) {
      const rows = state.tasks
        .filter((t) => q.get('status') === null || t.status === q.get('status'))
        .filter((t) => within(t.updatedAt, q.get('updatedSince'), q.get('updatedBefore')))
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      return json(200, {
        items: rows.slice(offset, offset + limit),
        total: rows.length,
        limit,
        offset,
        grant: { decision: 'DECISION-EXAMPLE', until: '2099-03-01T00:00:00Z' },
      });
    }
    return json(404, { statusCode: 404, message: 'no such route' });
  };
  return ((input: string) => Promise.resolve(answer(input))) as unknown as typeof fetch;
}
