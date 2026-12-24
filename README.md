# Arcanada Assistant

Arcanada Assistant is a self-hosted Telegram assistant that routes requests to configurable integrations for knowledge, tasks, and other supported workflows.

The assistant receives messages through a Telegram bot and selects the integration that fits the request. It can handle text and, when transcription is configured, voice messages. It uses the services you configure; cloning this repository does not connect your bot to a hosted Arcanada installation.

## What you can do

- Ask questions or look up information in a connected knowledge service.
- Create or look up tasks through a configured task integration.
- Send a voice message for transcription when the integration is enabled.
- Receive configured briefings and review requests that require confirmation in Telegram.

Capabilities depend on the integrations and permissions available to your deployment. A disabled or unavailable integration is not a substitute for a successful result.

## Start here

- [Local development](docs/local-development.md): install dependencies, run tests, and start an instance with services you control.
- [Configuration](docs/configuration.md): set up the bot and optional integrations.
- [How it works](docs/how-it-works.md): follow a request from Telegram to its result.
- [Security reporting](SECURITY.md): report vulnerabilities privately.

## Source layout

- [`apps/assistant`](apps/assistant/): webhook handling, request routing, adapters, and background jobs.
- [`packages/core`](packages/core/): shared client interfaces, validation, and health utilities.
- [`docs`](docs/): public documentation.

Released under the [MIT License](LICENSE).

## About

Arcanada Assistant is a project of the Laboratory of Autonomous Systems and Technologies (LAST), Arcanada: <https://arcanada.ai/en/>. Contact: mail@arcanada.ai.

Status: Building, as shown on the [project page](https://arcanada.ai/en/ecosystem/arca-assistant).
