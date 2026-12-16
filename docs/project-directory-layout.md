# Project directory layout

Status: proposed architecture; evolve incrementally with the roadmap. The project name is `texivora`; implemented internal packages use the private `@texivora` scope. Future package examples remain architectural proposals.

## Goals

- Start with a small, deployable TypeScript monorepo using pnpm workspaces.
- Separate deployment entrypoints from reusable domain and infrastructure code.
- Keep the standalone Plugin SDK independently versioned and published.
- Treat first-party plugins as consumers of public SDK contracts, not privileged platform modules.
- Add packages when a real boundary or second consumer justifies them; do not scaffold the entire target tree on day one.

See [architecture](architecture.md), [development](development.md), [roadmap](roadmap.md), [plugin SDK](plugin-sdk.md), [registry](registry.md), and [settings](settings.md).

## 1. Initial MVP (Stage 1)

```text
texivora/
├── README.md
├── AGENTS.md
├── docs/
├── apps/
│   ├── studio/
│   │   ├── src/
│   │   │   ├── routes/
│   │   │   │   ├── -components/
│   │   │   │   ├── _auth/
│   │   │   │   │   ├── -layout.tsx
│   │   │   │   │   ├── login.tsx
│   │   │   │   │   └── signup.tsx
│   │   │   │   ├── _studio/
│   │   │   │   │   ├── -layout.tsx
│   │   │   │   │   ├── -components/
│   │   │   │   │   ├── index.tsx
│   │   │   │   │   ├── index/-components/sharing.tsx
│   │   │   │   │   └── workspaces.tsx
│   │   │   │   └── invitations/$token.tsx
│   │   │   ├── server/
│   │   │   ├── lib/
│   │   │   └── styles/
│   │   ├── public/
│   │   ├── tests/
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   └── wrangler.jsonc
│   └── website/
│       ├── src/routes/
│       ├── package.json
│       ├── vite.config.ts
│       └── wrangler.jsonc
├── packages/
│   ├── ui/
│   │   ├── src/
│   │   │   ├── components/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   └── styles/
│   │   ├── components.json
│   │   └── package.json
│   ├── kernel/
│   │   ├── src/
│   │   │   ├── identity/
│   │   │   ├── workspaces/
│   │   │   ├── applications/
│   │   │   ├── authorization/
│   │   │   ├── scopes/
│   │   │   └── index.ts
│   │   ├── tests/
│   │   └── package.json
│   ├── backend/
│   │   ├── src/
│   │   │   ├── auth/
│   │   │   ├── config/
│   │   │   ├── email/
│   │   │   ├── logging/
│   │   │   ├── media/
│   │   │   ├── private/
│   │   │   ├── public/
│   │   │   └── services/
│   │   ├── test/
│   │   └── package.json
│   └── database/
│       ├── src/
│       │   ├── schema/
│       │   ├── repositories/
│       │   ├── client.ts
│       │   └── index.ts
│       ├── migrations/
│       ├── tests/
│       ├── drizzle.config.ts
│       └── package.json
├── tests/
│   └── e2e/
├── scripts/
├── .github/workflows/
├── .env.example
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
└── tsconfig.base.json
```

This is a proposed starting tree, not an assertion that files or commands already exist. TanStack Start route conventions and Cloudflare configuration must be validated when scaffolding. Keep API/server functions in Studio initially; split out an API Worker only when independent deployment or external API needs justify it.

| Path                | Responsibility                                                                                                                                                                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/studio`       | TanStack Start management UI and initial server entrypoints. Workspace switcher, application management, invitations and settings.                                                                                                      |
| `apps/website`      | Public website. No database, image storage, secrets or session access.                                                                                                                                                                  |
| `src/routes`        | Routing, loaders and route-level composition; delegate business logic.                                                                                                                                                                  |
| Route files         | Nested folders, one per path segment, never flat dot-separated names; a route with children is `route.tsx` inside its folder.                                                                                                           |
| Route modules       | Primary page components inline beside route configuration and page-specific hooks; no thin wrappers importing separate page files. React Layout pages are the exception: their default state lives in a lazy module, such as `-panes/`. |
| Route `-components` | Supporting UI only; shared route-shell components live at the nearest common route ancestor.                                                                                                                                            |
| Route `-layout.tsx` | App-specific React Layout definitions for the owning auth or Studio route family.                                                                                                                                                       |
| `packages/ui`       | Shared shadcn components, hooks, utilities and theme styles, imported through explicit package exports.                                                                                                                                 |
| `src/server`        | Studio server functions that pass requests to `@texivora/backend/private`. No business logic. Never import `backend.ts` from browser modules.                                                                                           |
| `packages/backend`  | Effect services for authentication, workspaces, applications, sharing, images, email and logging. Server-only. `./private` serves Studio; `./public` is reserved for the API Worker.                                                    |
| `src/lib`           | Small application-specific helpers; not a dumping ground for domain logic.                                                                                                                                                              |
| `packages/kernel`   | Identity, scope, grants, workspace/application domain services and interfaces. No React, HTTP or Cloudflare dependencies in domain logic.                                                                                               |
| `packages/database` | Drizzle schemas, connection factory, repository implementations, migrations and transaction adapters. Server-only.                                                                                                                      |
| `tests/e2e`         | Cross-package Playwright journeys, including workspace isolation and client sharing.                                                                                                                                                    |
| `scripts`           | Repeatable development, seed and maintenance scripts.                                                                                                                                                                                   |
| `.github/workflows` | CI checks and later deployment/release pipelines.                                                                                                                                                                                       |
| `docs`              | Source of truth for requirements, architecture and decisions.                                                                                                                                                                           |

The kernel defines repository interfaces; database implements them. `packages/backend/src/private/services.ts` wires concrete adapters into services. Avoid a kernel-to-database dependency cycle. Shared request/response schemas may live in kernel initially; split a contracts package only when needed. Use an actual server/client boundary, not merely a folder name.

## 2. Target platform monorepo (incremental)

```text
texivora/
├── apps/
│   ├── studio/                  # Management workspace and plugin store UI
│   ├── runtime/                 # Customer-facing application renderer
│   ├── api/                     # External APIs, webhooks, connections
│   └── worker/                  # Async consumers / durable orchestration entrypoints
├── packages/
│   ├── kernel/                  # Identity, scopes, grants, domain services
│   ├── database/                # Core persistence, migrations, adapters
│   ├── contracts/               # Shared serializable platform contracts
│   ├── capability-engine/       # Authorized queries/actions and discovery
│   ├── observability/           # Execution context, traces, audit, redaction
│   ├── changesets/              # Drafts, diffs, validation, apply, version history
│   ├── events/                  # Outbox, event contracts, dispatch
│   ├── jobs/                    # Background execution interfaces and adapters
│   ├── settings/                # Schemas, defaults, overrides, resolution
│   ├── plugin-runtime/          # Load, resolve and execute installed plugins
│   ├── registry/                # Package metadata, publishing, artifact access
│   ├── package-manager/         # Dependency resolution, lockfiles, upgrade plans
│   ├── composition/             # Dynamic contributions and extension resolution
│   ├── data-engine/             # Scoped plugin data models and access
│   ├── application-runtime/     # Manifests, routing and render model
│   ├── integrations/            # Service identities, connections and webhooks
│   ├── workflows/               # Event-driven orchestration
│   ├── ai-harness/              # Provider adapters, discovery, approval, execution
│   ├── ui/                      # Shared platform UI and settings rendering
│   └── test-utils/              # Platform-specific fixtures and integration harness
├── plugins/
│   ├── notes/                   # Reference plugin
│   ├── support/
│   ├── cms/
│   ├── forms/
│   ├── contacts/
│   ├── services/
│   ├── locations/
│   ├── scheduling/
│   ├── booking/
│   ├── payments/
│   ├── notifications/
│   ├── templates/
│   ├── documents/
│   ├── reviews/
│   ├── calendar/
│   ├── exports/
│   └── waitlist/
├── tests/
│   ├── e2e/
│   ├── integration/
│   └── compatibility/
├── scripts/
├── docs/
└── .github/workflows/
```

These are logical boundaries, not a requirement for a separate process or deployment per package. The registry can remain a module behind the API until independent deployment is warranted. Workflow infrastructure and a customer-facing workflow builder plugin are different layers: the latter consumes the former through public capabilities. Similarly, the settings engine is infrastructure, while a plugin's settings are its declared configuration and UI contributions.

### Deployment entrypoints

- Studio: administrative UI, workspace/application management, store and settings shell.
- Runtime: optional hosted customer-facing surfaces; headless applications do not require it.
- API: external clients, scoped application connections, registry endpoints and webhooks when extracted.
- Worker: queue consumers, migrations/upgrade orchestration and scheduled jobs; split by workload only as needed.

Each deployable owns its environment validation, bindings, entrypoint and deployment config. Share Cloudflare adapters through packages where useful. PostgreSQL is externally managed and accessed through an appropriate connection strategy such as Hyperdrive; R2 stores artifacts/assets. Do not assume uploaded JavaScript can execute dynamically in a bundled Worker. Validate isolated runtime options before promising executable plugin delivery.

### Core package responsibilities

| Package             | Owns                                                                          | Does not own                                     |
| ------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------ |
| kernel              | Scope, authorization, identity and application lifecycle                      | Business plugins, UI, provider implementations   |
| capability-engine   | Validation, permission checks, invocation, execution lifecycle                | Individual business handlers                     |
| observability       | Structured logs, audit, trace correlation and redaction                       | Business records or configuration history        |
| changesets          | Versioned configuration edits and approvals                                   | Reversal of arbitrary external effects           |
| events / jobs       | Reliable dispatch, retries, idempotency contracts                             | Plugin-specific business workflows               |
| settings            | Defaults, inheritance, field definitions, validation, effective configuration | Plugin-specific settings values                  |
| registry            | Immutable releases, artifacts, tags, changelogs, publishing grants            | Executing uploaded code                          |
| package-manager     | Exact dependency graph, install/upgrade plans, compatibility                  | Business behavior                                |
| plugin-runtime      | Installation lifecycle, controlled contexts and execution adapters            | Private plugin-specific shortcuts                |
| composition         | Stable contribution IDs, overrides, extension points and ordering             | Authorization bypasses                           |
| data-engine         | Scoped model registration and data access                                     | Unrestricted SQL for plugins                     |
| application-runtime | Versioned app manifests, surfaces and component/data-source resolution        | A specific client's hardcoded website            |
| integrations        | Scoped connections, external API adapters and secrets references              | Global implicit access                           |
| workflows           | Trigger/action execution and orchestration                                    | A second business action implementation          |
| ai-harness          | OpenRouter/BYOK, scoped tools, approvals, model adapters                      | Direct database access or privileged actions     |
| ui                  | Shared components and settings renderer                                       | Server-only secrets or authorization enforcement |

## 3. First-party plugin package layout

```text
plugins/support/
├── package.json
├── plugin.json                  # Source or generated release manifest
├── CHANGELOG.md
├── README.md
├── src/
│   ├── index.ts                 # SDK plugin definition
│   ├── configuration/
│   │   ├── schema.ts
│   │   ├── defaults.ts
│   │   └── settings.ts
│   ├── permissions/
│   ├── models/
│   ├── actions/
│   ├── queries/
│   ├── events/
│   ├── extensions/
│   ├── contributions/
│   │   ├── management/
│   │   ├── application/
│   │   ├── workspace/
│   │   └── headless/
│   ├── components/
│   ├── server.ts
│   └── client.ts
├── migrations/
├── tests/
└── dist/                        # Generated, not hand-edited
```

Create only folders actually used by a plugin. `index.ts` declares capabilities, schemas, defaults and resolvers through the SDK; it does not hardcode each installation's settings or version. Configuration definitions expose fields, conditional visibility, dynamic options and permitted overrides. Contributions use stable IDs and may resolve dynamically from scoped settings, dependencies, permissions and extensions. Keep server and client entrypoints distinct; avoid shipping server code in browser artifacts. Plugin models and migrations use supported SDK/runtime contracts, not imports from the platform database package.

First-party source can live in the platform monorepo for development convenience, but each plugin is independently packaged and released to the registry. Published artifacts and immutable manifests live in artifact storage and registry metadata, not in application source directories. Installed versions, configuration and dependency lockfiles are persisted by scope. Publishing a release does not automatically upgrade installations. Use the same registry, installation and SDK contracts for official and third-party plugins. A trusted bundled-code adapter may be necessary initially; document its deployment limitations.

## 4. Standalone SDK repository

```text
plugin-sdk/
├── README.md
├── AGENTS.md
├── docs/
├── examples/
│   └── minimal-plugin/
├── packages/
│   ├── core/                    # @platform/plugin-sdk
│   │   ├── src/
│   │   │   ├── plugin/
│   │   │   ├── manifest/
│   │   │   ├── capabilities/
│   │   │   ├── settings/
│   │   │   ├── contributions/
│   │   │   ├── extensions/
│   │   │   ├── context/
│   │   │   └── index.ts
│   │   ├── tests/
│   │   └── package.json
│   ├── react/                   # Later: UI contracts and hooks
│   ├── testing/                 # Later: portable mock runtime and contract tests
│   └── cli/                     # Later: authoring, packaging and publishing
├── .changeset/
├── .github/workflows/
├── package.json
├── pnpm-workspace.yaml
└── pnpm-lock.yaml
```

Start at Stage 3 with core, tests and an example. The SDK owns public contracts and helpers, not platform runtime internals. It must not depend on Studio, PostgreSQL, Cloudflare or the platform repository. Platform runtime implements the SDK contracts. Use prerelease npm packages or temporary local links during development; CI and released plugins should consume published compatible versions. Changesets is a candidate for version/changelog automation. The SDK npm release and plugin registry release are separate processes. External application client SDK and CLI can become separate packages/repositories once their public interfaces stabilize.

## 5. Dependency rules

```text
apps (composition roots)
  ├── platform engines ──> kernel contracts / public SDK
  ├── infrastructure adapters ──> kernel contracts
  └── UI / transport adapters ──> public contracts

first-party and third-party plugins ──> public plugin SDK
plugin runtime ──> public plugin SDK + authorized platform services
public plugin SDK ──> no platform implementation packages
```

- Dependencies point toward contracts; inject concrete adapters at deployable entrypoints.
- Engines may call other engines through explicit interfaces; avoid cyclic imports and direct table access across ownership boundaries.
- Plugins communicate through declared capabilities, events and extension contracts, never another plugin's private source files.
- UI, API, workflows and AI invoke the same capability engine; hiding a route is not authorization.
- Enforce boundaries with package exports, lint/import restrictions and CI. No broad deep imports or cross-package relative paths.
- Keep shared types serializable across network/runtime boundaries; separate executable handlers from manifests and persisted configuration.

## 6. Tests, migrations and configuration

Colocate unit tests with the owning package or its `tests/` directory. Root integration tests cover cross-engine execution, real PostgreSQL scope isolation, registry installation and upgrade failure. Root browser tests cover client sharing, store setup, support tickets and AI approval. Compatibility tests verify published SDK contracts, old releases, stable contribution IDs and configuration migrations. Use separate test tenants and credentials; never production data by default.

Core SQL migrations belong to database; plugin-owned model/configuration migrations belong to the versioned plugin package and execute through controlled runtime migration mechanisms. Keep generated migration history under version control. Separate migration execution from application startup in production. The exact dynamic data model and plugin migration storage remain open decisions.

Use `.env.example` for variable names only; actual secrets live outside source control and are injected into deployables. Store customer/provider credentials encrypted or in appropriate secret storage; configuration references secrets rather than exposing them to UI or AI. Maintain dev/staging/production separation. Never commit generated artifacts, credentials or local database dumps.

## 7. Stage-by-stage creation plan

| Stage | Add when needed                                                                                                  |
| ----- | ---------------------------------------------------------------------------------------------------------------- |
| 1     | Studio, kernel, database, shared UI, docs, CI and end-to-end sharing tests                                       |
| 2     | Capability execution, audit/observability, events and changesets; extract packages only where useful             |
| 3     | Standalone SDK repo, plugin runtime, registry, package manager, settings and composition, Notes reference plugin |
| 4     | Support plugin and extension validation; workspace aggregation                                                   |
| 5     | AI harness and provider adapters                                                                                 |
| 6     | CMS, data engine and external connections/API                                                                    |
| 7     | Application runtime, forms and renderer                                                                          |
| 8     | Booking-related plugins, workflows, notifications and migrations                                                 |
| 9     | Public marketplace, isolated executable plugins, native distribution and advanced agents                         |

Do not scaffold native apps, separate microservices for every engine, marketplace billing, a universal plugin sandbox or all business plugins during Stage 1. A monorepo task runner beyond pnpm scripts is optional until build orchestration becomes a real bottleneck. Do not create a directory merely because it appears in the target tree.

## 8. Open decisions

Repository/package names, exact TanStack Start and Cloudflare deployment conventions, auth provider, PostgreSQL provider, runtime isolation, dynamic model storage, dependency resolver and settings merge semantics are not finalized. Record changes in [decisions.md](decisions.md). Update this document as actual boundaries emerge; keep the initial MVP structure aligned with working code rather than speculative scaffolding.
