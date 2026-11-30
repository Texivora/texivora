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

When external infrastructure is ready, Cloudflare delivery requires an onboarded sender domain, a `send_email` Workers binding named `EMAIL`, `EMAIL_FROM` containing the approved sender address, and `EMAIL_DELIVERY=cloudflare`. Add the binding to the intended deployment environment only, restrict its allowed senders, and regenerate types with `pnpm --filter @management-platform/studio cf:typegen`. These settings are deliberately absent from active Wrangler configuration. Merely providing a binding does not enable delivery. Cloudflare currently requires a paid Workers plan for arbitrary unverified recipients; verify provider requirements before activation.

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

Integration tests require PostgreSQL and default to the local `platform_test` database. Override `TEST_DATABASE_URL` for a dedicated test database; its name must end in `_test`. Tests apply migrations and create isolated fixture IDs without truncating existing data. Browser tests use local Studio and Mailpit, create test accounts and applications, and reuse an existing local dev server outside CI. Playwright starts Studio when necessary. Failed browser traces may contain local test session cookies and invitation tokens; keep `test-results` private and ignored. No production credentials or real customer data belong in these tests.

Generate schema changes with `pnpm --filter @management-platform/database db:generate`, review SQL ordering and constraints, then apply with `pnpm --filter @management-platform/database db:migrate` and an explicitly selected `DATABASE_URL`. Migration execution is separate from application startup. The initial generated scope-constraint migration required placing its unique constraint before the referencing foreign key; fresh-database integration tests cover this ordering.

CI retains the existing affected-package format/typecheck/unit/build checks and adds a PostgreSQL/browser acceptance job. These workflows are configured in the repository; a remote CI run is not implied by successful local checks.
