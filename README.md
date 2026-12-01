# Management Platform (working title)

An AI-optional, modular application platform for creating, operating and sharing applications from one workspace. Agencies, businesses and developers install versioned plugins, configure their behavior, compose experiences and expose capabilities through APIs. jfdevelops is the first customer, not necessarily the product brand.

## Start here

- [Product vision and scope](docs/product.md)
- [MVP and implementation roadmap](docs/roadmap.md) — start here for coding.
- [Architecture and infrastructure](docs/architecture.md)
- [Identity, sharing and security](docs/security.md)
- [Plugin SDK and runtime](docs/plugin-sdk.md)
- [Registry, marketplace and package management](docs/registry.md)
- [Settings and dynamic composition](docs/settings.md)
- [AI harness](docs/ai.md)
- [Observability, events and changesets](docs/operations.md)
- [First-party plugins and integrations](docs/plugins.md)
- [Client migration](docs/migrations.md)
- [Development and release instructions](docs/development.md)
- [Decision register](docs/decisions.md)
- [Agent instructions](AGENTS.md)

## First usable release

Create a workspace, register an application, invite a client to that application only, and manage both from a central dashboard. Add audit history and a minimal plugin lifecycle next. Do not wait for AI, a visual builder or a public marketplace to ship this first slice.

## Status

Stage 1 local development is underway. Studio supports email/password accounts, workspace and external application management, application-only invitations, revocation and minimal transactional audit records. The working title is not a cleared brand. The later-stage examples in these documents remain proposed contracts, not implemented APIs.

## Run locally

Install Node.js 24 or newer, pnpm as declared in `package.json`, and Docker with its Linux engine running. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm setup:local
pnpm dev
```

Open the public landing page at `http://localhost:3000` or Studio at `http://localhost:3000/studio`. Use `/signup` to create an account or `/login` to sign in. Email verification is temporarily disabled. Application invitations are captured in the local inbox at `http://localhost:8025` and are not delivered to real recipients. A production email adapter is implemented but inactive; see [delivery configuration](docs/development.md#email-delivery). PostgreSQL is bound to `127.0.0.1:55432`; its data persists in the Compose volume. Setup generates an ignored `apps/studio/.dev.vars` with a random auth secret and preserves an existing file.

Create a workspace, register two applications, and share one with a second account. The client receives read access to that application only. See [development](docs/development.md) for checks and [Stage 1 implementation status](docs/stage-one.md) for boundaries and remaining alpha work.

Local Studio uses the restricted `platform_app` database login. Schema migrations use separate `MIGRATION_DATABASE_URL` credentials and explicitly apply runtime grants. Rerunning local setup upgrades the original generated superuser connection while preserving other settings and custom connection strings; see [database privileges](docs/development.md#database-privileges).
