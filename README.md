# Texivora

An AI-optional app and service builder for creating, operating and sharing projects from one workspace. Agencies, businesses and developers install versioned plugins, configure their behavior, compose experiences and expose capabilities through APIs. jfdevelops is the first customer, not necessarily the product brand.

## Start here

- [Product vision and scope](docs/product.md)
- [MVP and implementation roadmap](docs/roadmap.md) — start here for coding.
- [Architecture and infrastructure](docs/architecture.md)
- [Identity, sharing and security](docs/security.md)
- [Plugin SDK and runtime](docs/plugin-sdk.md)
- [Plugin foundation design and first Notes slice](docs/plugin-design.md)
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

The original central-management alpha is complete. The current priority is project creation and navigation, followed by the application editor. Projects can represent applications, static sites, CMSs or API/backends and evolve without losing stored content. Application and static-site profiles include an owner-only draft page editor with a starter Home page, drawn rectangles, circles and text, drag/resize geometry, fitted Page/Overview/Split view modes, a unified Studio header and global creation/search command, session tabs and a start screen, movable Overview boards, contextual keyboard shortcuts, multi-selection/context actions and immutable save revisions. CMS and API profiles retain stored pages while page editing is disabled. Publishing, plugin elements, CMS editing and endpoint building remain subsequent slices. See the [current roadmap priority](docs/roadmap.md#current-priority-project-foundation-and-application-builder).

## Status

Stage 1 central management is deployed at studio.texivora.com, with invitation-only signup outside local development. Studio supports email/password accounts, workspace and external application management, application-only invitations, revocation and transactional audit records. Real invitation delivery is user-confirmed. See the [Stage 1 closeout evidence and remaining operational limits](docs/stage-one.md#stage-1-closeout-evidence). The later-stage examples in these documents remain proposed contracts, not implemented APIs.

## Run locally

Install Node.js 24 or newer, pnpm as declared in `package.json`, and Docker with its Linux engine running. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm setup:local
pnpm dev
```

`pnpm dev` runs Studio at `http://localhost:3000` and Website at `http://localhost:3001`. Use `/signup` to create an account or `/login` to sign in. Email verification is temporarily disabled. Application invitations are captured in the local inbox at `http://localhost:8025` and are not delivered to real recipients. Production uses Cloudflare email delivery; see [delivery configuration](docs/development.md#email-delivery). D1 runs locally through Wrangler, with persisted SQLite state under the ignored Studio `.wrangler` directory. Docker is used only for the local Mailpit inbox. Setup generates an ignored `apps/studio/.dev.vars` with a random auth secret and preserves an existing file.

Create a workspace, register two applications, and share one with a second account. The client receives read access to that application only. See [development](docs/development.md) for checks and [Stage 1 implementation status](docs/stage-one.md) for boundaries and remaining alpha work.

Studio uses a private Cloudflare D1 binding. `pnpm setup:local` applies the SQLite migrations locally; it never creates or migrates a remote database. Existing PostgreSQL data is preserved but is not automatically imported into D1. See [development](docs/development.md) for the migration boundary and production checks.
