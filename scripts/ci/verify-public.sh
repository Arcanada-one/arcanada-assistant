#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname -- "$0")/../.."

pnpm install --frozen-lockfile
DATABASE_URL="${DATABASE_URL:-postgresql://local:local@localhost:5432/assistant}" pnpm --filter assistant prisma:generate
pnpm --filter @arcanada/core build
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:coverage
pnpm audit --prod --audit-level=high
pnpm audit --audit-level=high
pnpm build
