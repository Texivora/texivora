# Development and release instructions

## Proposed repositories

Independent brand organization after naming clearance. Start with platform and standalone plugin-sdk repositories; avoid premature repository sprawl. Platform monorepo: apps/studio, apps/runtime (when needed), packages/kernel, capability-engine, plugin-runtime, settings, registry, plugins/notes and plugins/support. SDK repo: packages/core, later react/testing/cli, docs/examples. Registry service can split later. Existing jfdevelops libraries remain independent dependencies.

## Setup checklist

Choose PostgreSQL provider/local container and migration strategy; configure auth and environment validation; create pnpm workspace and TypeScript config; establish lint/typecheck/test/build scripts and CI; seed two workspaces/apps and test users; document local startup and required env vars without secrets. Exact commands depend on actual repo; do not invent runnable commands before scaffold. Use migration review, separate dev/staging/prod credentials, least privilege and backups. Cloudflare deployment spike before production.

## Testing

Unit: schemas, settings merge, resolver ordering, semver/dependency graph, permission checks. Integration: PostgreSQL isolation, capability execution, outbox retries, install/upgrade/migration failure, API revocation, audit redaction. Browser: invite/client view, Store install/settings, ticket flow, upgrade preview, AI approval. SDK contract tests and mock context; first-party plugins must not import private modules (enforce with lint/dependency checks). Test version compatibility and old installed release behavior. CI reports actual failures and skipped suites.

## Releases

Semantic versions and release changelogs for SDK and plugins; Changesets candidate. Build/test/validate/package/checksum/publish immutable artifact/assign tag/notify installations. Separate package release from platform deployment and application upgrade. Prerelease channels for internal sandbox; production pinned until approved. Document breaking contracts, config migrations and extension changes. Never overwrite a release. Security incident policy may block unsafe versions with audited operator action; design before public launch.

## Documentation maintenance

Update relevant docs alongside code, record decisions and alternatives, keep examples marked conceptual until verified. Avoid claiming APIs or commands exist until implemented. Use AGENTS.md for agent constraints; roadmap acceptance criteria define done. No client production changes or public publishing without explicit approval.

## Current Stage 1 commands

Shared UI components live in `packages/ui`, with shadcn registry sources, package exports and `components.json` configuration. Studio also has a `components.json` that targets the shared package. Prefer these components over native form controls and custom interactive widgets. Define each primary page component inline in its route file: auth uses `src/routes/_auth/login.tsx`, `signup.tsx` and their shared `-layout.tsx`. Apply the same pattern to Studio and invitations. Reserve `-components/` and `-utils/` for genuine supporting components and utilities at the nearest owning route; do not create a separate `page.tsx` behind a thin route wrapper. The `-` prefix excludes supporting files from route discovery. Shared source attribution is retained in `packages/ui/LICENSE.shadcn`.

Use Node.js 24 or newer and the pnpm version declared in the root manifest. `pnpm install --frozen-lockfile` installs workspace dependencies. With Docker's Linux engine running, `pnpm setup:local` starts PostgreSQL 17 and Mailpit, creates the dedicated `platform_test` database, generates local environment configuration if missing, and applies committed migrations to the local development database. It does not deploy or access production. `pnpm dev` serves the public landing page at `http://localhost:3000` and protected Studio at `/studio`, with workspace management at `/studio/workspaces`. Invitation emails are visible at `http://localhost:8025`.

## Email delivery

Production delivery is implemented but inactive. No external email service, DNS records or Workers email binding has been provisioned, and email verification remains disabled. `EMAIL_DELIVERY=disabled` rejects sends without contacting a provider. With no delivery mode, a configured loopback `MAILPIT_URL` selects local capture for compatibility with existing development files; without that URL, delivery defaults to disabled. New local setup writes `EMAIL_DELIVERY=mailpit`. Explicit Mailpit mode requires a loopback HTTP URL and never falls back to an external provider.

When external infrastructure is ready, Cloudflare delivery requires an onboarded sender domain, a `send_email` Workers binding named `EMAIL`, `EMAIL_FROM` containing the approved sender address, and `EMAIL_DELIVERY=cloudflare`. Add the binding to the intended deployment environment only, restrict its allowed senders, and regenerate types with `pnpm --filter @texivora/studio cf:typegen`. These settings are deliberately absent from active Wrangler configuration. Merely providing a binding does not enable delivery. Cloudflare currently requires a paid Workers plan for arbitrary unverified recipients; verify provider requirements before activation.

Provider errors are converted to a safe delivery failure without logging message bodies or provider responses. Invitation delivery failure revokes the newly created invitation rather than leaving a usable undelivered token. No silent transport fallback, durable queue or retries are implemented. Before private-alpha activation, validate actual recipient delivery, failure and revocation behavior, sender restrictions and environment isolation. Unit tests exercise the adapter with a fake binding; browser tests use Mailpit and send nothing externally.

```sh
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
pnpm test:integration
pnpm exec playwright install chromium
pnpm test:e2e
```

Integration tests require PostgreSQL and default to the local `platform_test` database. `pnpm setup:local` provisions its restricted login. To use another dedicated test database, supply both `TEST_DATABASE_URL` (restricted `platform_app` login) and `TEST_MIGRATION_DATABASE_URL` (migration owner), targeting the same host and database ending in `_test`. Tests apply migrations and grants through the owner connection, run application services through the runtime connection, and use the owner only for privileged inspection and failure injection. They create isolated fixture IDs without truncating existing data. Browser tests use local Studio and Mailpit, create test accounts and applications, and reuse an existing local dev server outside CI. Playwright starts Studio when necessary. Failed browser traces may contain local test session cookies and invitation tokens; keep `test-results` private and ignored. No production credentials or real customer data belong in these tests.

Generate schema changes with `pnpm --filter @texivora/database db:generate`, review SQL ordering and constraints, then apply with `pnpm --filter @texivora/database db:migrate` and an explicitly selected `MIGRATION_DATABASE_URL`. The command deliberately does not fall back to runtime `DATABASE_URL`. It applies reviewed migrations followed by `packages/database/permissions/runtime.sql`; provision the restricted `platform_app` login first. Migration execution is separate from application startup. The initial generated scope-constraint migration required placing its unique constraint before the referencing foreign key; fresh-database integration tests cover this ordering.

## Development inspectors

Run `pnpm dev` and open the TanStack Devtools button at the bottom right of any page. Its panels include TanStack Router, Query, Form, React Layout · Studio and React Layout · Auth. The layout inspectors receive the complete definition objects, so created resource pages, semantic composables and mounted activity remain visible. The React Layout Vite plugin adds development source links and temporary render-state previews; previews do not change server authorization or stored data.

The inspector module loads lazily after hydration inside the root Query provider and Router context. An `import.meta.env.DEV` guard removes its dynamic import from production builds, while the Vite plugins retain their default production stripping. There is no production opt-in in this repository. This follows the [TanStack integration](https://tanstack.com/devtools/latest/docs/quick-start) and the installed React Layout devtools plugin contract.

## Workspace image storage and logging

Workspace CRUD includes confirmed soft deletion from the detail page or switcher's context menu. The additive deleted_at migration is applied by local setup alongside image_key. Runtime may update this marker but cannot hard-delete workspaces or applications. Deleted scopes retain their records and image objects, while server authorization denies their applications, images and invitation acceptance. Integration tests exercise cross-owner denial, grant revocation, audit rollback and concurrent acceptance/deletion.

`pnpm setup:local` applies the additive workspace `image_key` migration and updated runtime grants. In Studio, open a workspace, choose Edit workspace, and upload or remove its image. PNG, JPEG and WebP files up to 1 MiB are supported; the workspace's initial is the fallback. Uploads, reads and removal are owner-only HTTP operations. The `WORKSPACE_IMAGES` R2 binding uses local Wrangler storage with remote access disabled; keep the ignored `.wrangler` data if local images should persist across restarts. No Cloudflare bucket has been created by local setup. A private production bucket and lifecycle/backup policy require separate provisioning and validation before deployment.

Structured JSON logs appear in the dev-server console. `LOG_LEVEL` is configured in Wrangler and defaults to info; use debug/info/warn/error and regenerate types with `pnpm --filter @texivora/studio cf:typegen` after binding/configuration changes. Server responses provide `x-execution-id` for correlation with operation logs and mutation audit. Logs omit request bodies, files, credentials, raw errors and provider responses. See [the logging contract](operations.md#implemented-stage-1-logging-foundation) for severity, redaction and deployment limits.

## Database privileges

`DATABASE_URL` belongs to the runtime login, while `MIGRATION_DATABASE_URL` belongs only to the migration process. Never place migration credentials in Studio's `.dev.vars`, deployed Worker bindings or browser configuration. Local setup creates `platform_app` without superuser, database/role creation, replication or RLS bypass attributes, then runs migrations as the Compose owner and applies explicit grants. The runtime login must own no application objects or database and belong to no other roles; grant application rejects those configurations. The committed local password and `permissions/local-role.sql` are development-only. Production provisioning must use separate credentials and a provider-appropriate non-owner migration/runtime arrangement; do not run the local bootstrap there.

Runtime can manage Better Auth tables for authentication/session lifecycle, read and insert workspaces/applications, update only their editable metadata, manage application grants, and create or accept/revoke invitations. It cannot update workspace ownership, application scope, invitation recipient/hash/expiry, delete workspaces/applications, create schema objects, access migration history, or read/update/delete/truncate audit records. Audit insertion remains part of each business transaction. Audit inspection and controlled maintenance require separate operator access. Explicit grants provide no automatic runtime access to future tables; update the reviewed privilege script with schema changes. Database CREATE/TEMPORARY and public-schema CREATE are revoked from PUBLIC in each application database.

Existing local setup only replaces a `DATABASE_URL` matching the original generated Compose superuser URL; all other configuration and custom connection strings remain unchanged. After upgrading an existing configuration, restart the dev server. Manually configured environments must switch their own runtime connection to the restricted login. No business rows or table definitions change in this slice, and no production migration or credential provisioning is performed.

These privileges limit the runtime service's powers; they do not provide row-level tenant isolation. Server authorization and scoped queries remain mandatory. PostgreSQL RLS with authenticated transaction-local context, pooled connection behavior and recipient-bound invitation acceptance remains the next security slice. Production role provisioning, pooling and restore still require independent validation.

CI retains the existing affected-package format/typecheck/unit/build checks and adds a PostgreSQL/browser acceptance job. These workflows are configured in the repository; a remote CI run is not implied by successful local checks.

## Formatting

`pnpm format` uses Biome with two-space indentation, an 80-column line width and single quotes in JavaScript and JSX, matching the corresponding IDE Prettier preferences. Biome and Prettier use different printing algorithms, so these settings do not guarantee identical wrapping in every case. The IDE formatter selection remains unchanged. Generated files, build outputs, skill files and lockfiles remain excluded through `biome.json`.

The command retains the repository's ESLint fix pass for coding conventions. `pnpm format:check` checks Biome formatting and ESLint; `pnpm lint` and `pnpm lint:fix` run ESLint separately.

`pnpm format` also applies Biome's `organizeImports` assist to sort import sources and named imports and merge compatible duplicate imports. `pnpm format:check` rejects unsorted imports. Biome linting stays disabled in these commands; ESLint continues enforcing the repository coding rules.

`pnpm install` installs the tracked pre-commit hook through the root prepare script. Commits run lint-staged, applying the same Biome formatting/import organization and ESLint fixes to staged source files. lint-staged preserves unstaged changes, including partially staged files, and stages formatter changes automatically.

## Authentication configuration

Run `pnpm setup:local` after this update to apply migration `0005` and the runtime grants for durable auth rate limits, then restart Studio. Local setup has no production effect. `AUTH_IP_SOURCE` defaults to `local` and is supported only with a loopback `BETTER_AUTH_URL`; all local auth traffic shares the same client bucket, including browser tests. Forwarded address headers cannot change this bucket. A 429 response includes Retry-After; wait for that window before retrying a test suite that exhausted an endpoint limit.

Remote environments require a canonical HTTPS `BETTER_AUTH_URL` and explicit `AUTH_IP_SOURCE=cloudflare`. The auth route requires Cloudflare runtime request metadata and a valid CF-Connecting-IP; ordinary proxy headers alone are insufficient. Configure and validate these at the intended Worker before alpha deployment. HTTPS cookies use the Secure prefix, so moving from local HTTP to HTTPS requires a fresh login. See [security](security.md#stage-1-authentication-boundary) for session lifetimes, limits, failure behavior and retention limitations. No production configuration or migration is performed by this change.

## Row security and local upgrades

Run `pnpm setup:local` after upgrading to migration `0006`, then restart Studio. Tenant queries now require actor-scoped transactions; direct SQL through platform_app without context returns no tenant rows. Management and sharing factories establish this context from authenticated identity. Maintenance/inspection of retained rows uses separate operator credentials. Never add migration credentials to Studio to bypass a policy failure.

Migration `0006` and its server code must be released together. The older server code does not set actor context and fails closed under the new policies. Update runtime grants after migrations, including explicit function execution grants and removal of direct invitation accepted_at updates. Security-definer helpers must be owned by the migration/table owner; do not transfer them to runtime or force owner RLS without redesigning those helpers. See [row security](security.md#stage-1-row-level-security) for the trust boundary and tests. Local verification does not establish Hyperdrive or production pool compatibility.
