import type { IMuneraClient } from '../../agents/munera/munera.client.js';
import type {
  MuneraTask,
  MuneraTaskQuery,
  TaskPageResult,
} from '../../agents/munera/munera.schemas.js';

export const AGENT_KEY_FORBIDDEN_ENVELOPE = {
  message:
    'This route is not available to an agent API key. Authenticate as a user, or ask for the route to be scoped (DEMO-1010).',
  error: 'Forbidden',
  statusCode: 403,
} as const;

export const DIGEST_GRANT_REQUIRED_ENVELOPE = {
  code: 'DIGEST_GRANT_REQUIRED',
  scope: 'workspace-digest',
  message:
    'The workspace task digest is available only to an agent API key named in ' +
    "Muneral's workspace digest grant list (DEMO-1011). Scoping the route grants nothing " +
    'by itself: the grant is per agent and merges as its own pull request.',
  workspaceId: '00000000-0000-4000-8000-000000000001',
} as const;

export const DIGEST_GRANT_EXPIRED_ENVELOPE = {
  code: 'GRANT_EXPIRED',
  scope: 'workspace-digest',
  message:
    'The workspace digest grant for this key expired at 2099-03-01T00:00:00Z. ' +
    'It is renewed by a pull request citing a program decision, not by an environment edit (DEMO-1011).',
  workspaceId: '00000000-0000-4000-8000-000000000001',
  until: '2099-03-01T00:00:00Z',
  decision: 'DECISION-EXAMPLE',
} as const;

export const UNAUTHORIZED_ENVELOPE = {
  message: 'Unauthorized',
  statusCode: 401,
} as const;

const PROJECT = '00000000-0000-4000-8000-000000000002';

function row(
  id: string,
  title: string,
  status: MuneraTask['status'],
  priority: MuneraTask['priority'],
  updatedAt: string,
): MuneraTask {
  return {
    id,
    projectId: PROJECT,
    title,
    description: null,
    status,
    priority,
    createdAt: '2026-09-01T09:00:00.000Z',
    updatedAt,
  };
}

export const MUNERAL_BOARD: readonly MuneraTask[] = [
  row(
    '00000000-0000-4000-8000-000000000003',
    'DEMO-1003 — Prepare a demo',
    'in_progress',
    'critical',
    '2026-09-24T06:10:00.000Z',
  ),
  row(
    '00000000-0000-4000-8000-000000000004',
    'DEMO-1012 — Review the onboarding guide',
    'in_progress',
    'high',
    '2026-09-24T05:00:00.000Z',
  ),
  row(
    '00000000-0000-4000-8000-000000000005',
    'DEMO-1013 — Update a sample checklist',
    'todo',
    'high',
    '2026-09-22T11:00:00.000Z',
  ),
  row(
    '00000000-0000-4000-8000-000000000006',
    'DEMO-1014 — Draft a help page',
    'todo',
    'critical',
    '2026-09-21T08:30:00.000Z',
  ),
  row(
    '00000000-0000-4000-8000-000000000007',
    'Мелкая правка без префикса',
    'todo',
    'low',
    '2026-09-20T08:30:00.000Z',
  ),
  // Done INSIDE the Istanbul day of 2026-09-24 (23rd 21:30Z is already the 24th locally).
  row(
    '00000000-0000-4000-8000-000000000008',
    'DEMO-1015 — Review sample results',
    'done',
    'high',
    '2026-09-23T21:30:00.000Z',
  ),
  row(
    '00000000-0000-4000-8000-000000000009',
    'DEMO-1016 — Verify an example import',
    'done',
    'medium',
    '2026-09-24T15:00:00.000Z',
  ),
  // Done BEFORE that day started (20:00Z on the 23rd is 23:00 local on the 23rd).
  row(
    '00000000-0000-4000-8000-000000000010',
    'DEMO-1017 — Prepare a release note',
    'done',
    'high',
    '2026-09-23T20:00:00.000Z',
  ),
  row(
    '00000000-0000-4000-8000-000000000011',
    'DEMO-1005 — Archive a completed example',
    'archived',
    'low',
    '2026-09-24T09:00:00.000Z',
  ),
];

export interface StubOptions {
  board?: readonly MuneraTask[];

  unavailable?: Extract<TaskPageResult, { kind: 'unavailable' }>;

  calls?: MuneraTaskQuery[];

  grant?: { decision: string; until: string; renewalDueAt?: string };
}

export function stubMuneraClient(opts: StubOptions = {}): IMuneraClient {
  const board = opts.board ?? MUNERAL_BOARD;
  const client: Partial<IMuneraClient> = {
    isCircuitOpen: () => false,
    queryWorkspaceDigest: (query: MuneraTaskQuery) => {
      opts.calls?.push(query);
      if (opts.unavailable) return Promise.resolve(opts.unavailable);
      const matched = board.filter((t) => {
        if (query.status !== undefined && t.status !== query.status) return false;
        if (query.projectId !== undefined && t.projectId !== query.projectId) return false;
        if (
          query.updatedSince !== undefined &&
          Date.parse(t.updatedAt) < Date.parse(query.updatedSince)
        ) {
          return false;
        }
        if (
          query.updatedBefore !== undefined &&
          Date.parse(t.updatedAt) >= Date.parse(query.updatedBefore)
        ) {
          return false;
        }
        return true;
      });
      const limit = query.limit ?? 50;
      const offset = query.offset ?? 0;
      return Promise.resolve({
        kind: 'ok',
        page: {
          items: matched.slice(offset, offset + limit),
          total: matched.length,
          limit,
          offset,
          // the real route answers these four additive keys on every
          // 200. The stub answers them too, so a reader that ignores `grant`
          // fails a test here rather than in production on day 23.
          counted: "every task of the key's own workspace matching the filters, before paging",
          generatedAt: '2026-09-25T06:00:00.000Z',
          auditEventId: '11111111-2222-3333-4444-555555555555',
          grant: opts.grant ?? {
            decision: 'DECISION-EXAMPLE',
            until: '2099-03-01T00:00:00.000Z',
            renewalDueAt: '2099-02-22T00:00:00.000Z',
          },
        },
      });
    },
  };
  return client as IMuneraClient;
}
