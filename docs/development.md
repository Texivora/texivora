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
