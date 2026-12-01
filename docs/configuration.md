# Configuration

[The environment template](../.env.example) uses placeholders and local service examples. It is not a ready-to-run deployment. Supply the real values through the environment or a secret manager. Never commit tokens, passwords, deployment coordinates, or copies of runtime logs.

| Purpose               | Settings                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Local service         | `NODE_ENV`, `PORT`, `LOG_LEVEL`                                                                                                          |
| PostgreSQL and Redis  | `DATABASE_URL`, `REDIS_URL`                                                                                                              |
| Telegram webhook      | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (at least 32 characters)                                                                 |
| Identity provider     | `AUTH_ARCANA_BASE_URL`, `AUTH_ARCANA_JWKS_URL`, `AUTH_ARCANA_JWT_ISSUER`, `AUTH_ARCANA_JWT_AUDIENCE`                                     |
| Model service         | `MODEL_CONNECTOR_BASE_URL`, `MODEL_CONNECTOR_HEALTH_URL`, `MODEL_CONNECTOR_DEFAULT_MODEL`, `MODEL_CONNECTOR_API_KEY`                     |
| Integration endpoints | Use the corresponding base URL and credential settings in [the template](../.env.example); enable only the features you are configuring. |
| Optional briefings    | `BRIEFING_TIMEZONE`, `BRIEFING_MORNING_TIME`, `BRIEFING_EVENING_TIME`                                                                    |

The [configuration schema](../apps/assistant/src/config/configuration.ts) defines accepted values. Some endpoint settings are required for validation even when their feature is disabled. Use endpoints and credentials that you control for live features. Keep the database and cache on a protected network. Ensure the webhook secret matches exactly on both the bot and the receiving server.
