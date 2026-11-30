# Decision register

## Agreed product requirements

Central workspace/application management and scoped sharing; independent application identity and headless APIs/connections; modular first-party and customer plugins; standalone SDK built early and dogfooded; early npm-like registry/store with immutable releases, changelogs and scoped installations; dynamic contributions and defaults; marketplace-configurable settings and extension settings; opt-in AI with OpenRouter and BYOK; proper logging, auditing and changesets; Support plugin with customer and management surfaces; early usable MVP; rebuild existing client sites on platform. PostgreSQL preferred over Convex for this platform. Independent brand/org preferred, not finalized.

## Proposed implementation defaults (review before committing)

Cloudflare Workers + external PostgreSQL/Hyperdrive, Drizzle, Better Auth, R2/Queues/Workflows; React/TanStack/shadcn/Tailwind; separate SDK repository; Notes reference then Support; capability engine and settings engine; lock graph with one version per package/scope initially; trusted bundled/declarative early runtime; PWA before native; release Changesets and GitHub Actions. Examples throughout are sketches, not stable APIs.

## Open decisions and spikes

| Decision | Needed before | Validation |
|---|---|---|
| Brand, domain, GitHub/npm namespace, trademark | Public identity | Exact product/registry/domain checks and legal clearance as appropriate |
| PostgreSQL provider, Cloudflare integration, cost | Production alpha | Connection pooling, transaction/RLS behavior, measured cost and latency |
| Auth provider and grant inheritance | Stage 1 | Invitation, revocation, tenant isolation tests |
| Execution context, outbox and changeset semantics | Stage 2 | Failure/retry/concurrency tests |
| SDK schema/inference and package boundaries | Stage 3 | Reference plugin and contract tests |
| Dynamic executable runtime | Stage 3 spike | Independent version activation, isolation, quotas, deployment cost; no arbitrary eval |
| Dependency/peer/optional resolution and version coexistence | Stage 3 | Conflicts, cycles, two-app version test |
| Settings merge, stable IDs, resolver timing and extension precedence | Stage 3 | Overrides, reset, migration, conflict and authorization tests |
| Plugin-owned data and migrations | Stage 3/6 | Scope-aware access, rollback limitations, dynamic model benchmark |
| AI provider policy and cost limits | Stage 5 | BYOK security, approvals, prompt injection and budget tests |
| Client parity and privacy obligations | Migration | Actual repo review, data inventory, vendor/legal assessment |
| Native distribution | Later | Store rules, signing, remote code and economics |

No current vendor pricing, availability, trademark or runtime capability research was performed for this bundle. No code, deployment or repository changes were made. Update this register as decisions are validated.
