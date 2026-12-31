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
