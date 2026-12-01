# Local development

Use Node.js 24 (see [`.nvmrc`](../.nvmrc)) and the pnpm version pinned in [`package.json`](../package.json). Install dependencies from the repository root:

```sh
nvm use
corepack enable
pnpm install --frozen-lockfile
pnpm lint
pnpm test
pnpm build
```

Use `bash scripts/ci/verify-public.sh` to run formatting, lint, type checks, test coverage, dependency audits, and a build together. It does not deploy the application. Some integration tests use local PostgreSQL and Redis.

No production access is required to build the code or run the unit suites. End-to-end tests that exercise integrations may require separate test services.

## Start an instance

1. Create a dedicated Telegram test bot. Run PostgreSQL and Redis locally or use your own development instances. Do not reuse production credentials or data.
2. Copy [`.env.example`](../.env.example) to `.env`. Replace every placeholder with values for your own instance. Read [Configuration](configuration.md) before starting.
3. In a shell where those variables have been exported, apply migrations and start the server:

   ```sh
   pnpm --filter assistant prisma:generate
   pnpm --filter assistant prisma:migrate:deploy
   pnpm --filter assistant start:dev
   ```

4. Check the local instance with `curl -i http://localhost:3800/health`. Readiness can report dependencies as unavailable when their endpoints are not configured or reachable.
5. To receive actual messages, register the bot webhook with an HTTPS URL you control and the webhook secret from your instance. Never expose the database, cache, or internal service endpoints to make webhook delivery work.
