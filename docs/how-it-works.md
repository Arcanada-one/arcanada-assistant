# How it works

1. The Telegram webhook validates the request and passes supported messages to the application.
2. The assistant routes text or commands to the appropriate adapter. If enabled, voice messages are transcribed before the request is handled.
3. Each adapter calls the service configured for that capability. Actions covered by approval policy wait for confirmation before execution.
4. The result is returned to the conversation. The health endpoint exposes readiness information; it is not proof that a user action succeeded.

## Try a workflow

After configuring the corresponding adapters, try `/wiki <query>` to search your knowledge service or `/task <title>` to request task creation. Use `/status` to see the service state. Keep testing on data you control. An unavailable integration should be diagnosed from the local environment rather than retried indefinitely.

See [Configuration](configuration.md) and [Local development](local-development.md).
