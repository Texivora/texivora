# Decision register

## 2026-12-07 — Reduce private-repository Actions usage

CI consolidates formatting, release-policy validation and affected-package checks into one runner setup. All affected browser projects share one runner and service setup, with two Playwright workers rather than separate Studio shards and a Website runner. Identical package build/typecheck commands run once; distinct app builds and unit/integration/browser coverage remain required.

A successful main run records `validated/main` independently from the existing deployment markers. Strictly version-only manifest changes, changelogs and consumed changesets can reuse a matching validated runtime; a branch name alone grants no exemption. Changed dependencies, scripts, source, workflow or lockfile contents, and unknown validation baselines retain heavy validation. Deployment retries still compare against `deployed/<app>`, and deployment smoke tests, automatic release PRs and exact-head release merges remain unchanged. This changes CI behavior without publishing packages, changing the account's spending settings or deploying production from this working session.

## 2026-12-03 — Headless plugin foundation and Notes proof

The agreed direction is headless plugin contracts plus reusable implementations, with application-owned presentation and explicit extension bindings. The SDK lives in a separate monorepo; first-party plugins remain here. Core owns onboarding and framework-independent form integration, with React, devtools and React devtools as separate package boundaries. Registry registration generates immutable plugin identity outside authored definitions; display names are non-unique. Dynamic onboarding, optional collaboration, logging plugin boundaries, release/storage constraints and unresolved execution/lifecycle choices are recorded in the [plugin foundation design](plugin-design.md).

Start with the bounded Notes proof and required infrastructure rather than completing audit/log viewers first. This entry records the initial planning decision. The released SDK and implemented Notes backend now establish dedicated D1 storage, bundled execution and owner-write/client-read authorization, as recorded in the 2026-12-04 decision below and the [implementation plan](../plans/notes-runtime.md). Registry publication, independent executable deployment and Studio rendering remain later work.

## 2026-12-03 — Stage 1 closeout evidence and operational limits

The user confirmed working application invitations and authorized recovery/retention checks, a bounded D1/auth check and status-document reconciliation. Production and alpha R2 lifecycle inspection found only seven-day incomplete-multipart abort rules; no stored-object expiration was configured or changed. A disposable production icon was downloaded, deleted, restored from the downloaded copy and hash-verified, then removed. Existing user objects and D1 pointers were untouched. This verifies manual restore mechanics, not automated backups. Existing workspace retention and explicit image/feedback deletion behavior remain unchanged; no new erasure policy is introduced.

A production session endpoint check made 24 anonymous reads at concurrency three: all returned 200 with private/no-store and execution correlation, observed p95 869 ms and maximum 908 ms. This is a bounded availability check, not a capacity or authenticated tenant-access test. All 44 backend unit tests and 53 integration tests passed during closeout; five production smoke checks and both HTTP-to-HTTPS redirects passed. Full browser tests and authenticated production isolation were not rerun. Automated R2 backups, recovery objectives, sustained load/cost validation, scheduled limiter retention and bounce automation remain explicit operational limits. No deployment, production migration or later-stage implementation was performed.

## Shared React Layout page contracts

The Studio definition now composes the standard header, heading, actions, overflow menu and content once. Schema-backed options provide page copy, primary actions, secondary menu items and unavailable-view links; optional includes permit runtime overrides for detail titles and authorized actions. Default-state custom props carry query status and retry callbacks, while route-owned children contain domain content. Loading, failure/retry and unavailable presentation are shared. The contract lives on the default render-state definition so its props are inferred separately from Loading/Error/NotFound states.

Standard pages use createResourceLayout directly. In the installed React Layout release, makeComposable returns the raw Layout composable with semantic members and bypasses the shared renderer; it does not customize that renderer. Reserve it for genuine structural overrides. Shared UI primitives remain composable and action slots accept React nodes, preserving route-specific markup and authorization. This refactor retains the full-width top-aligned layout, visible primary buttons, separate secondary menus, URL panels and persistent shell, with no schema or migration changes.

## Texivora repository and package identity

The root project is texivora, internal packages use @texivora/studio, @texivora/database, @texivora/kernel and @texivora/ui, and the Worker configuration names texivora-studio. Imports, lint boundaries, shadcn aliases, package filters and documentation follow this identity. These packages remain private; no npm namespace claim or publication is implied. This is a source/configuration rename with no database migration, production deployment, directory move or Docker volume rename. Existing local database and image storage remain in place.

## Development inspectors

TanStack Devtools hosts Router, Query, Form and separate React Layout inspectors for the Studio and auth definition graphs. Retain the complete definition results and derive existing shell/factory exports from them so inspection uses the same live definitions as the application. Mount the inspectors once at the root, lazily and client-only in development, with development Vite instrumentation. Production builds omit the inspector module and UI; this adds no platform capability or production observability service.

## Studio layout, workspace images and early logging

The rail's workspace switcher shows the active owned workspace's image or initial; the All workspaces view uses the Texivora mark. The secondary header contains only the active workspace name, with no duplicate avatar or Workspace label. An empty owned workspace offers an Add application CTA, replaced by a plus to the left of the Applications section label when applications exist. Creation links remain scoped to an owned workspace. A separate public-home link sits immediately above the account monogram at the bottom; the monogram opens account details and sign-out. Collapsing preserves the rail and moves applications into compact named icon links. On mobile the combined navigation remains a drawer.

Every Studio resource page uses the same React Layout content structure: a top bar flush with the top of the viewport, containing the sidebar toggle, active page title, visible primary action buttons and a right-aligned shadcn overflow menu for secondary actions. Content fills the available width below, with ordinary internal padding and no centered maximum-width page wrapper. Breadcrumbs and duplicate large page headings are removed. Page descriptions remain available to assistive technology. Central semantic Header, Actions, Menu and Content composables own presentation, while route modules supply titles, buttons, menu items and content. Resource identity and open editors remain URL-driven; this presentation change requires no database migration.

Workspace deletion is an owner-authorized soft deletion, confirmed by typing its name. It atomically marks the workspace deleted, revokes its invitations, removes application grants and inserts an audit record. All workspace/application/image access excludes deleted workspaces. Workspace locks serialize deletion with application writes, image pointer updates and invitation creation/acceptance/revocation. Database records and private image objects remain retained; deletion is not data erasure and there is no restore flow in this slice. This avoids destroying audit evidence or silently presenting retained applications as accessible. The additive deleted_at migration and explicit runtime column grant are required; no hard-delete privilege is introduced.

The Studio design uses a compact global icon rail with the Texivora mark, workspace/application sidebar and spacious content canvas adapted to the existing visual identity. The workspace dropdown uses shadcn menu primitives with actual TanStack Link items and per-workspace shadcn context menus for implemented resource actions. Context menus are a preferred interaction pattern for future resource surfaces where useful actions exist. The central React Layout definition exposes resource-aware semantic regions and shared asynchronous states; generated resource pages use its shared renderer and typed configuration rather than reproducing page templates. The reference project was inspected for its layout-definition/composable patterns; Studio retains its own router, Zod adapter, data/auth stack and inline primary route modules.

Workspace images use the Workers-native private R2 binding, simulated locally without external provisioning. PostgreSQL stores an opaque nullable image key, and only the workspace owner can read or change the image. File signatures are restricted to PNG/JPEG/WebP with a 1 MiB bounded read. Replacement/removal are audited in the metadata transaction, with best-effort object cleanup and explicit cleanup diagnostics. The workspace's first character is the display fallback. The production bucket and lifecycle policy remain deployment gates.

Structured logging is required in Stage 1, superseding any interpretation that it waits for Stage 2. A field-allowlisted JSON logger and shared request boundaries provide severity, timing, outcome, safe errors and a server execution ID shared with mutation audit and response headers. Raw provider messages, errors and request payloads are not logged. Native Workers observability is the initial collection path; production retention, access, alerting and cross-service tracing remain unvalidated. Later-stage viewers/outbox infrastructure are still deferred.

## Studio resource routes and composable presentation

The user's UI revision makes `/studio` the authenticated persistent layout for all Studio pages. Workspaces and applications have dedicated overview and resource routes, with resource IDs in the path. Search parameters describe only within-page view state such as editing and sharing. This supersedes the earlier workspace/editor/share query-based resource selection. Sidebar navigation lists the authorized applications for the route's workspace rather than global Applications/Workspaces buttons. The sidebar has no brand/logo row; workspace management remains in the workspace switcher's menu. Shared page UI exposes structural primitives instead of a fixed title/description/actions prop template. Route-owned primary pages remain inline, while reusable application cards and editor forms are genuine supporting components.

## Stage 1 runtime database privileges

Local runtime uses the non-owner `platform_app` login with no superuser, role/database creation, replication, RLS bypass or role memberships. The migration owner applies schema changes and an explicit runtime grant script through `MIGRATION_DATABASE_URL`; runtime `DATABASE_URL` is never a migration fallback. These are separate processes and credentials. Privilege setup is repeatable and grants no automatic access to new tables. Column-level UPDATE grants exclude ownership, application scope and invitation identity/expiry. Audit access is INSERT-only for runtime, and integration tests prove PostgreSQL permission denials rather than relying on UI restrictions.

Auth tables retain the CRUD permissions required by Better Auth. This is a trusted server-runtime boundary, not isolation from arbitrary customer SQL or code. Server-side authorization and scoped queries still enforce tenants; RLS with authenticated transaction-local context and invitation acceptance is the next independent slice. Local tests now run services with runtime credentials and reserve the owner connection for migration, audit inspection and failure injection. Production provisioning and Workers/Hyperdrive pooling remain unvalidated. No production changes or business-data migration are performed.

The grant design follows PostgreSQL 17's [privilege model](https://www.postgresql.org/docs/17/ddl-priv.html) and [column-level GRANT rules](https://www.postgresql.org/docs/17/sql-grant.html). This decision supersedes the earlier local superuser-backed test limitation without claiming completed RLS isolation.

## URL-driven navigation state

Route search validation always uses a separately named Zod schema passed directly to validateSearch. Search types are inferred from that schema. Optional panel/editor values use explicit fallback to undefined for unsupported inputs, preserving the existing default-view behavior without manual parsing callbacks.

TanStack Router path parameters identify Studio pages and resources; validated search parameters describe within-page state such as editors and sharing panels. Components derive visible mode from the URL and resolve IDs against authorized data; URL parameters do not establish trusted scope. Form drafts and transient request status stay local. This avoids duplicate local navigation state and makes direct links, refresh and browser history work consistently. The search-state rule also applies to future filters, sorting and pagination when introduced; none are added speculatively.

## 2026-11-30 — Public homepage and inactive production email

The public homepage lives at `/`; the authenticated management application lives at `/studio`, with workspaces at `/studio/workspaces`. Auth success and invitation acceptance enter Studio. Route modules, the persistent React Layout shell and its supporting components stay colocated under `routes/studio`. The landing page uses existing shared brand tokens and shadcn primitives and describes only implemented Stage 1 behavior.

Cloudflare Email Service's native Workers binding is the initial production delivery adapter, matching the selected runtime without adding a provider SDK or browser credentials. It is implemented against generated Workers `SendEmail` types and the current structured binding API. External delivery requires an explicit `cloudflare` mode, sender and binding; active Wrangler configuration includes none of these. No external setup or delivery is authorized by this change. Mailpit remains local-only; absent delivery configuration disables sending. Provider errors expose a safe message, and the existing invitation-revocation-on-failure behavior remains. External delivery validation and provider readiness remain Stage 1 release gates; durable delivery/outbox stays Stage 2. Email verification remains temporarily disabled.

The adapter follows the [Cloudflare Workers email API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/) and [send binding restrictions](https://developers.cloudflare.com/email-service/configuration/send-bindings/), checked on 2026-11-30. No provider account, domain or DNS changes were made.

## Texivora visual identity

The imported `brand/brand.json` and SVG assets supply the early application identity: navy `#1B2A4A`, ink `#081B2D`, paper `#F5F7FB` and orange `#FF9E48`. Shared shadcn theme tokens in `packages/ui` map these to accessible surfaces and controls, including dark-theme values. Orange is an accent rather than light text on a light surface. Auth and Studio share the supplied logo and Texivora name. The brand export specifies no typography, so the existing font stack remains until typography is selected.

## Agreed product requirements

Central workspace/application management and scoped sharing; independent application identity and headless APIs/connections; modular first-party and customer plugins; standalone SDK built early and dogfooded; early npm-like registry/store with immutable releases, changelogs and scoped installations; dynamic contributions and defaults; marketplace-configurable settings and extension settings; opt-in AI with OpenRouter and BYOK; proper logging, auditing and changesets; Support plugin with customer and management surfaces; early usable MVP; rebuild existing client sites on platform. PostgreSQL preferred over Convex for this platform. Independent brand/org preferred, not finalized.

## Proposed implementation defaults (review before committing)

Cloudflare Workers + external PostgreSQL/Hyperdrive, Drizzle, Better Auth, R2/Queues/Workflows; React/TanStack/shadcn/Tailwind; separate SDK repository; Notes reference then Support; capability engine and settings engine; lock graph with one version per package/scope initially; trusted bundled/declarative early runtime; PWA before native; release Changesets and GitHub Actions. Examples throughout are sketches, not stable APIs.

## Open decisions and spikes

| Decision                                                             | Needed before    | Validation                                                                            |
| -------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------- |
| Brand, domain, GitHub/npm namespace, trademark                       | Public identity  | Exact product/registry/domain checks and legal clearance as appropriate               |
| PostgreSQL provider, Cloudflare integration, cost                    | Production alpha | Connection pooling, transaction/RLS behavior, measured cost and latency               |
| Auth provider and grant inheritance                                  | Stage 1          | Invitation, revocation, tenant isolation tests                                        |
| Execution context, outbox and changeset semantics                    | Stage 2          | Failure/retry/concurrency tests                                                       |
| SDK schema/inference and package boundaries                          | Stage 3          | Reference plugin and contract tests                                                   |
| Dynamic executable runtime                                           | Stage 3 spike    | Independent version activation, isolation, quotas, deployment cost; no arbitrary eval |
| Dependency/peer/optional resolution and version coexistence          | Stage 3          | Conflicts, cycles, two-app version test                                               |
| Settings merge, stable IDs, resolver timing and extension precedence | Stage 3          | Overrides, reset, migration, conflict and authorization tests                         |
| Plugin-owned data and migrations                                     | Stage 3/6        | Scope-aware access, rollback limitations, dynamic model benchmark                     |
| AI provider policy and cost limits                                   | Stage 5          | BYOK security, approvals, prompt injection and budget tests                           |
| Client parity and privacy obligations                                | Migration        | Actual repo review, data inventory, vendor/legal assessment                           |
| Native distribution                                                  | Later            | Store rules, signing, remote code and economics                                       |

The original planning bundle did not validate vendor pricing, availability, trademarks or runtime capabilities. The dated records below distinguish later implementation evidence from that original proposal.

## 2026-11-30 — Stage 1 implementation decisions

The initial Stage 1 implementation plan was approved for development. The user additionally requires TanStack DB, TanStack Form, React Layout and create-error; Multi-step Form is included when a flow actually needs multiple steps. These choices do not authorize later-stage features or production deployment.

| Decision                      | Choice and rationale                                                                                                                                       | Evidence / remaining limits                                                                                                                                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace/toolchain           | Retain pnpm, Vite+, TypeScript, Biome/ESLint and the existing affected-package CI; replace the unused web starter with Studio.                             | Local package scripts exercise the actual workspace; separate Node test configuration avoids running unit tests through the Workers plugin.                                                                                                    |
| Studio                        | React 19, TanStack Start/Router/Query/DB/Form, Tailwind 4 and React Layout 4.3.0 with its Zod adapter.                                                     | Start client/server Workers builds and browser integration are exercised locally. TanStack DB is pinned to the installed `1.0.0-rc.1.6`; its Query adapter and collection lifecycle are validated by the browser journey.                      |
| Error/input contracts         | Zod input schemas and create-error 0.2.1 domain error family in kernel.                                                                                    | Boundary validation and authorization tests; transports expose safe messages and structured failure codes.                                                                                                                                     |
| Identity                      | Better Auth email/password with 12-character minimum, required verified email and disabled session cookie cache.                                           | Local registration, verification and sign-out journey; production recovery/delivery/security settings remain release gates.                                                                                                                    |
| Stage 1 roles                 | One workspace owner and explicit application-only read client grants; no implicit workspace membership.                                                    | PostgreSQL negative tests and direct server-function request denial under a client's session. Custom roles, groups and ownership transfer are deferred.                                                                                        |
| Invitation semantics          | 48-hour single-use recipient-bound hashed tokens; verified recipient required; row-locked transactional acceptance; revocation invalidates pending copies. | Expiry, wrong/unverified recipient, replay, revocation and concurrent acceptance tests against PostgreSQL.                                                                                                                                     |
| Development persistence/email | PostgreSQL 17 and Mailpit in Compose, loopback ports 55432 and 8025; reviewed Drizzle migrations run explicitly.                                           | Setup and fresh-test-database migration checks. Production database/provider and email transport are not selected.                                                                                                                             |
| Package boundaries            | Private internal `@texivora/kernel` and `@texivora/database`; Studio composes the current server services.                                                 | Lint enforces kernel/client import restrictions, and framework server-only markers protect implementation modules. No public namespace reservation is implied. Additional repository interfaces wait for a concrete reusable service boundary. |
| Mutation audit                | Audit inserts share the mutation transaction; safe operation metadata and server-generated execution IDs, plus structured failure codes.                   | Integration tests cover redaction, scope constraints and mutation rollback when audit insertion fails. Full audit views, outbox and changesets remain Stage 2.                                                                                 |
| Production isolation          | Server authorization and scoped queries are implemented; RLS and least-privilege database roles remain explicit alpha gates.                               | No claim of validated pooled RLS or production tenant isolation is made from local superuser-backed tests.                                                                                                                                     |

See [Stage 1 status](stage-one.md) for implemented behavior and remaining release gates. No public publishing, client migration or deployment has been performed.

## 2026-11-30 — Auth routes and shared UI revision

This revision supersedes the earlier verified-email requirement and deferred shared-UI package decision at the explicit request of the user. Email verification is temporarily disabled for signup, login, session access and invitation acceptance. Signup signs in immediately. Recipient email matching, hashed expiring single-use invitation tokens, scoped authorization and revocation remain enforced; existing auth verification fields are retained without falsifying their values.

Login and signup have dedicated `/login` and `/signup` routes. A separate React Layout auth definition owns their persistent shell, shared configuration and semantic Card regions; each page creates its resource-specific layout. Studio uses a separate persistent React Layout shell with shadcn Sidebar navigation.

`packages/ui` now owns shared shadcn components, hooks, utilities and theme styles, exposed through explicit package exports. Prefer these controls, fields, cards, alerts and navigation components across all application screens; retain native elements where they provide document semantics or structure without a shadcn counterpart. App-specific layout composition and feature logic stay in Studio. TanStack Form remains responsible for form state and validation; shadcn FieldError renders validation feedback.

Route-owned files are colocated with their routes rather than separated into top-level `features` and `layouts` directories. Each primary page component stays inline in its route module, alongside its route configuration and hooks. Auth and Studio definitions live in their route families as `-layout.tsx`; only actual supporting UI, such as sharing and shell components, uses the nearest owning `-components/` directory. Do not extract a primary page into a `page.tsx` behind a thin route wrapper. This clarification supersedes the initial over-split page folders and is recorded in `jf-coding-conventions`. The router's non-route prefix preserves the public URL tree. Cross-route server services and reusable `packages/ui` primitives retain their shared scope.

## 2026-12-01 — Dialogs and navigation cache

Studio uses URL-controlled shadcn dialogs for creation, settings and sharing, keeping the resource page mounted beneath them. Workspace deletion retains its confirmation AlertDialog. Loaders use the installed Query client static cache-read option, followed by separate background prefetches with 30-second freshness; static reads apply only to loaders, while observers retain normal invalidation and refetch behavior. This avoids awaiting stale-data refreshes during cached navigation. Parent session reads use a 30-second query cache, with null results removed and sign-out clearing cached data. Server-side authorization remains mandatory on every operation. No schema or migration changes are required.

Route-owned dialog components read search state, path identity and authenticated actor context themselves, resolving resource records through the existing query cache. Pages mount these components without identity or navigation callback props. Form components render fields and actions only; dialogs own the single heading and surface. Shared UI primitives remain composable and independent of routes.

## 2026-12-01 - Studio settings overlay

Workspace and application editing now share one persistent settings overlay mounted in the authenticated `/studio/settings` route. React Layout defines its shell, semantic frame, breadcrumb header and independently scrolling content. The two settings sections list owned resources and link directly to `/studio/settings/workspaces/:workspaceId` and `/studio/settings/applications/:applicationId`; the existing Edit workspace and Manage application links therefore open the selected resource directly. The settings parent route validates `settingsQuery` for list filtering with a named Zod schema; section and resource identity come from dedicated paths. Resource identity stays in path parameters, while forms, images and deletion continue using the existing scoped operations and query cache.

The layout follows Arielie's persistent settings overlay and the supplied T3 Code reference: a section sidebar, top breadcrumbs, restrained resource rows and responsive full-height content. At narrow widths the section navigation becomes a compact horizontal row. Account-menu Settings provides a general entry point. Creation and sharing retain their focused dialogs; deletion retains its explicit AlertDialog confirmation. This supersedes separate editing dialogs, adds no business capabilities or dependencies, and requires no database migration. Closing settings reveals the current resource page; refresh and browser history reconstruct the overlay from the URL.

Settings page actions use a fixed bottom-right footer outside the scrolling content. Form actions remain connected to their TanStack Form subscriptions through a composable action slot and explicit HTML form associations. Workspace and application forms use their shared Zod input schemas for blur and submit validation; server boundaries still revalidate every mutation.

## 2026-12-01 - Server-filtered settings and inline application registration

Settings name searches use TanStack Pacer with a 300 ms debounce and the validated `settingsQuery` URL value. The applications list additionally validates `workspace` as a UUID search filter. Separate settings queries filter names and ownership in SQL; their cache keys remain under the existing mutation-invalidation prefixes. Literal search escapes SQL wildcard characters. Application-only grants do not authorize owner settings results. No schema or migration change is required.

Settings breadcrumbs use shared shadcn Breadcrumb primitives. Resource creation links sit beside search controls. Application registration is inline at `/studio/settings/applications/new`, using a single TanStack Form with Zod validation for workspace selection and application fields, rather than opening a dialog inside settings. Workspace selection is an unsaved form draft and is not trusted for authorization; the save operation rechecks ownership.

## 2026-12-01 — Durable auth limits and explicit session transport

Stage 1 uses Better Auth's atomic custom consume contract backed by PostgreSQL rather than request-local or process-memory counters. Migration `0005` adds HMAC-keyed fixed-window buckets, an expiry index and explicit runtime grants. Concurrent clients share a single upsert decision; storage failure rejects the request. Traffic performs bounded expired-bucket cleanup. Secret rotation resets limiter namespaces, and scheduled retention and deployed load validation remain release work.

Session policy is explicit: seven-day lifetime, daily activity refresh, one-hour freshness, no cookie session cache, host-only HTTP-only SameSite=Lax cookies and Secure cookies on HTTPS. Origin/CSRF protections stay enabled and trust only the configured canonical origin. Loopback development uses one non-spoofable local address bucket. Remote operation explicitly requires Cloudflare addressing, runtime metadata and a valid edge-provided address; arbitrary forwarding headers are discarded. Auth responses are private/no-store and rate-limit responses expose Retry-After. Email verification remains disabled. Local tests exercise concurrency, transport validation, cookie attributes, session expiry/revocation and origin denial; deployment and production migrations remain separately authorized release gates.

## 2026-12-01 — Transaction-local tenant row security

Stage 1 adds RLS to tenant tables as defense in depth alongside server authorization. Owner-only workspace rows and application grants are evaluated against authenticated, transaction-local actor identity. Management/sharing use a single actor transaction per operation; nested successful scopes restore prior context and failed scopes roll back. No actor identity is accepted from a URL or client payload. Existing session/auth and rate-limit storage stay outside tenant RLS.

Fixed-search-path, table-owner SECURITY DEFINER helpers avoid recursive policy queries without exposing workspace or invitation records. Their PUBLIC execute privileges are revoked. Invitation redemption moves to one narrow database function that derives the recipient from the stored user, validates the supplied token hash and lifecycle state, serializes with workspace deletion, and commits the grant, acceptance and audit together. Runtime loses direct update access to accepted_at. Owner/table bypass is deliberate for these helpers; production migration ownership must remain separate from runtime.

Migration `0006` is additive and preserves tenant records, but changes SQL visibility and requires the matching actor-scoped server code and refreshed runtime grants. Old application code will fail closed after migration. Coordinate the code/migration rollout; rolling code back alone is insufficient. No automatic rollback that disables RLS is provided. Local raw-SQL, connection-reuse, concurrency and lifecycle tests cover the current implementation; production pooling/provider validation remains a release gate.

## 2026-12-02 — Cloudflare-native D1 migration (validated locally)

The user selected Cloudflare-native storage, superseding the PostgreSQL/Hyperdrive target and the PostgreSQL RLS implementation above. Stage 1 will use a private D1 binding, SQLite/Drizzle schema, R2 images and Cloudflare email delivery. No remote database or deployment is authorized by this local migration. Existing PostgreSQL volumes and committed migrations remain available for recovery; they must not be applied to D1. Existing data is not automatically copied into the new local database.

D1 has no PostgreSQL roles, RLS, transaction-local actor settings or stored procedures. Server-derived actor identity, scoped reads and capability checks remain mandatory. Writes use atomic D1 batches containing a checked authorization assertion, mutation statements and audit insertion. A transient mutation-check row has a named CHECK constraint requiring authorization to evaluate true; the same batch removes it. Failed authorization, constraints or audit insertion roll the entire batch back. Invitation redemption rechecks persisted recipient identity, token hash, expiry, revocation, workspace state and single-use state inside the batch. Image-pointer updates compare the previously read key to avoid concurrent replacement cleanup races. Audit update/delete triggers enforce append-only behavior against ordinary writes; binding access remains trusted and is not row-level isolation.

Implementation order: SQLite schema and separate D1 migrations; atomic mutation services; SQLite auth adapter and durable limiter; local Wrangler/Miniflare setup and negative/concurrency tests; owner/client browser acceptance; documentation cleanup and remote release checks. Acceptance requires sibling read/write denial, deletion/redemption serialization, one concurrent invitation acceptance, audit failure rollback, durable limiter counts, session lifecycle and unchanged management UI. D1 backup/restore, production delivery, domain/cookies and remote binding validation remain open until actually exercised.

Local completion evidence: SQLite migrations apply through Wrangler; formatting/lint, typecheck, 23 unit tests, 16 Miniflare D1 integration tests, all 12 browser acceptance tests and the production build pass. No remote resource was provisioned, no production migration/deployment occurred and no PostgreSQL data was imported. Stage 1 remains open for remote release gates.

## 2026-12-02 — Cloudflare alpha environment

The user approved provisioning a first remote environment and has no domain yet, so alpha uses https://texivora-studio-alpha.joey-finkel.workers.dev with email disabled. The Wrangler `alpha` environment has its own Worker, D1 database, R2 bucket and generated auth secret; local bindings stay simulated. Signup is open to anyone with the URL.

Evidence: all 10 applicable browser tests pass against the deployed URL after adapting three local assumptions. Cloudflare's edge rejects a forged CF-Connecting-IP header (403), development tools are absent in production, and invitation acceptance used a token inserted directly in D1 because email is disabled. A failed send revoked its invitation; a wrong recipient was rejected. Audit and workspace-owner triggers reject direct writes.

Recovery: restoring D1 by bookmark removed a marker row and kept the schema. An earlier restore by timestamp, 17 seconds after the migrations, returned to before them and emptied the database, so migrations were reapplied. No real user data existed. Record a bookmark before risky work and restore by bookmark. R2 recovery, email delivery, load, limiter retention and cost remain unvalidated.

## 2026-12-02 — Website and Studio split

The user owns texivora.com and chose the [deployment boundaries](architecture.md#deployment-boundaries). This supersedes earlier entries that put the homepage at `/` and Studio at `/studio` in one app. Website is `apps/website`; Studio keeps authentication, APIs and data. They share only `packages/ui`. Website uses ordinary links and cannot read sessions; lint blocks imports of server packages.

Studio pages drop the `/studio` prefix and `/` opens applications or login. Login, signup, invitation and API paths are unchanged. Old links redirect with a temporary 307. Redirect targets are encoded per segment so they stay on the Studio origin. No database migration is needed.

The user also decided that only they and invited people may sign up at launch, and that invitations come from invitations@texivora.com. Neither is implemented yet. No production resource, domain or deployment was created by this change; the deployed alpha still runs the previous single app.

## 2026-12-02 — Production launch and pipelines

Studio is live at studio.texivora.com with its own D1 database, R2 bucket, secrets and email sender. Website is live at texivora.com; it reuses the former alpha Worker, whose bindings and secret were removed. Sign-up is invitation-only outside local development: the owner address, or a live invitation token matching the email. A signed-out visitor keeps the token through sign-up. Live checks covered denied sign-up, invited sign-up, acceptance and provider acceptance of a real invitation; test data was removed by bookmark restore. This supersedes the earlier statement that sign-up limits and email were not implemented.

CI runs only affected packages. Merging to main deploys affected apps. Open: HTTPS redirect in the Cloudflare zone, R2 recovery, load, limiter retention and cost.

## 2026-12-02 — Application icons

The user asked that applications show their site's favicon, fall back to a monogram, and let owners upload an icon or switch between the three. The choice and both stored images are separate columns, so switching loses nothing. Favicons are copied to R2 instead of linked, so viewers' browsers do not contact other sites. The additive migration gives existing applications the favicon choice; they show a monogram until an owner refreshes the site icon.

## 2026-12-02 — Invitation links

The user chose `/invitations/{token}` over a URL fragment. The value stays an unguessable token rather than the invitation ID because the database stores only its hash. Login and signup carry it in the `invitation` search parameter. Fragment links are no longer read; production had no open invitations.

## 2026-12-02 — Responsive dialogs

The user asked for the Glammed by Arielie pattern. Studio dialogs use `ResponsiveDialog` from `packages/ui`: a dialog from 768 px and a Vaul drawer below. Forms send their actions to the fixed footer. Crossing that width while a form is open remounts it and loses unsaved text. The invitation page uses the shared site header without a card. On phones, `/settings` is a list of sections; each section has a bar with Back, its title and Close instead of the sidebar, breadcrumbs and Done button. On desktop `/settings` shows Workspaces.

## 2026-12-02 — Backend package

The user asked to move the backend out of Studio and build it with Effect so private and public APIs stay separate. It is a package, not a Worker: Studio still runs it in its own Worker, and `texivora-api` can use the public entry point later. Login, permissions, audit history and the database did not change. The database batch still checks permission, applies the change and writes the audit record together.

## 2026-12-02 — Feedback button

The user asked for the King of Vinland's Saga feedback button in Studio, visible only to the owner email, with each submission opening a GitHub issue. Everything goes into one issue by default; items can be moved to other issues or kept for later. Issues link to images that only the owner can open. The same content sent twice returns the existing issue. Feedback is not in the audit history, because audit records need a workspace; the request log and the issue itself record it. No migration is needed.

Signing out removes everything the account kept in the browser: cached data and anything in storage whose key starts with `texivora-`, including feedback that was not sent. An expired session or a different account, such as after a sign-in in another tab, reloads the page, which empties its memory. Stored data is cleared when a different account signs in, so the same person keeps unsent feedback. Query keys therefore do not hold a user ID.

During local development, every signed-in user can use feedback. Elsewhere it stays limited to the owner email.

While annotating, clicking an element opens a note, and holding Ctrl (Command on a Mac) while clicking selects several elements for one note. The toolbar also offers the entire page. Touch screens have no key to hold, so they annotate one element or the page. A note's selector field holds comma-separated selectors, so notes saved earlier still work.

Feedback attachments are deleted from R2 when their GitHub issue closes, using a signed, repository-checked Issues webhook and a server-written per-issue file manifest. Split issues retain separate files. Deletion is permanent even if reopened. Partial deletion retains the manifest for operator redelivery; no database migration is required. GitHub webhook configuration and Worker secrets remain deployment prerequisites.

## 2026-12-03 — Feedback issue auto-close on merged fix PR

Feedback issues stay open while a fix is in progress so their private images remain available. Fix PRs include `Fixes #<n>`. When that PR merges, a T3 scheduled task closes only open issues authored by `app/texivora-feedback` that the merged PR references (`Fixes`, `Closes`, `Resolves`, `Relates to`, or bare `#n`). Closing an abandoned PR does not close the issue. Closing the issue still permanently deletes its R2 images through the existing GitHub App webhook.

## 2026-12-02 — Independent automated project releases

Apps and packages use independent Changesets versions with no linked or fixed groups. Private projects are versioned and tagged without npm publishing. The existing six projects receive an initial 0.1.0 changeset; the root manifest is tooling only. PRs carry a changeset or an explicit empty changeset for non-release work. Successful main CI prepares a release PR; merging it applies generated versions/changelogs, and successful CI records immutable per-project tags. GITHUB_TOKEN-created release PRs receive an explicit workflow dispatch so they run CI without an additional secret. Existing automatic app deployments and deployed markers remain separate. No data migration or production configuration is changed by this setup.

## 2026-12-02 — Studio update notice

The user asked for a shadcn toast when an open Studio tab is out of date, only for signed-in users. Each build contains the version from `apps/studio/package.json`. Open tabs ask `/api/version` every five minutes and when the window regains focus.

The `Toaster` is in the root layout so any page can show a toast; the version check belongs to each layout. `_studio` shows a toast with a Refresh action and never refreshes by itself, so unsaved work waits for the user. `_auth` refreshes silently, once per version, only when every field is empty and unfocused. Invitation pages and the website do not check. Refreshing an idle Studio session is not implemented because Studio cannot yet tell whether every form is unchanged. A deploy that does not change the Studio version triggers nothing.

## 2026-12-03 — Automatic releases

The user asked for automatic changeset publishing and chose merging the release PR automatically with GitHub releases over releases alone or npm. A release PR merges once its CI passes, without a review; feature PRs still need a person. This replaces the earlier rule that a person merges the release PR. The private repository's plan has no branch protection or built-in auto-merge, so a CI job merges the exact commit that was tested. Because merges by GITHUB_TOKEN start no workflow, that job starts CI on main, so CI started by hand on main now also deploys. Projects stay private and nothing goes to npm.

## 2026-12-03 — Application icon picker

The user asked for one popover with Site logo, Custom and Monogram tabs, shown as a drawer on mobile, and for a monogram background color. `ResponsivePopover` follows `ResponsiveDialog`. Opening a tab only previews it; each tab has a button that applies it. The open tab is in the URL. The color is a nullable column, where null is the default, so the additive migration changes no existing icon and works with the old code. Only lowercase six-digit hex colors are accepted. Monogram text is black or white, whichever has more contrast.

## 2026-12-03 — Discord deployment notifications

Automatic deployments send one Discord success message per CI run, after all affected apps deploy, pass smoke tests and record their deployed commits. The message lists each deployed app, version and current release changelog entries, with long notes shortened and linked to the full changelog at the deployed commit. This replaces one message per app; release preparation and tagging do not announce deployment. Failure notifications remain separate. No runtime or data migration is required.

## 2026-12-03 — Account appearance

Studio defaults application icons to circles. Settings → Appearance offers visual Circular, Rounded square and Square choices for all application logos and monograms, including settings, navigation, cards and icon previews. Workspace images keep their existing shape. The choice belongs to the signed-in account and syncs through the server; open devices refresh it on window focus or page reload. It is not a workspace or application setting.

The additive 0004 migration creates account appearance and append-only appearance audit tables. A missing preference resolves to circular without creating a record. Typed private operations validate shapes, accept no account identity and derive the user from the session. Each save and its execution-correlated audit event commit atomically. Existing data is preserved, the old application can run with the added tables, and rolling back code leaves stored preferences intact. No production migration or deployment is part of this change.

## 2026-12-04 — First persisted Notes backend

The Notes contract lives in `plugins/notes` and imports the released public SDK and Zod only. The platform supplies D1 persistence through the contract's host storage interface. The first proof uses dedicated Notes and installation tables, with a composite application/installation foreign key and immutable scope identities. Installation permissions are the two read/write flags; current application grants remain the existing join table. Workspace owners can read/write, current application clients can read, and deleted workspaces or revoked clients lose access on execution.

Installations pin the single bundled Notes implementation by opaque plugin ID, exact version and normalized source fingerprint, with SDK 0.1.0 declared by that executable mapping. This is a trusted bundled source pin, not a published registry artifact or arbitrary package loader. Unknown versions, mismatched fingerprints, disabled installations and missing permission flags are denied. Display names do not identify plugins. There is no automatic upgrade or destructive uninstall.

Private install/list/create/update operations derive identity from the authenticated session and reuse the SDK capability handlers. Mutations check current authorization, installation state and expected note revision inside the D1 batch that also writes the note and audit event. Note revisions increment independently of installation configuration revisions. Lists use timestamp/ID cursor ordering. SDK 0.1.0 hides handler failure details, so stale writes fail without partial changes but do not yet return a dedicated conflict response. Migration 0005 is additive; rolling back application code leaves the new tables intact. Production migration, deployment and Studio rendering remain outside this backend change.

## 2026-12-07 — Projects and builder foundation

The user selected an app/service builder direction. Projects replace applications as the top-level product concept, with application, static-site, CMS and API/backend profiles. The existing physical `applications` table and foreign keys stay in place to preserve identity, grants, icons, invitations and Notes scope. Additive D1 migration 0006 gives old rows the application profile and configuration revision 1. No production migration or deployment is part of this change. Rollback to older code preserves the columns and data, but older runtimes do not enforce profile compatibility; do not run them against downgraded projects without a compatibility plan.

Type changes require workspace ownership and an expected configuration revision, and atomically commit the type, next revision and execution-correlated audit event. Unsupported functionality is disabled rather than deleted. The current trusted Notes host supports application/API profiles only and checks this on reads, installs and transactional writes. This is a bounded host policy pending the standalone SDK targets contract, not a general plugin compatibility resolver. Downgrading does not modify installation enable flags or note revisions.

Studio now uses project routes and a compact type-specific workspace. Old application links redirect, including the sharing panel. Settings paths, icon endpoints and existing application operations remain compatibility interfaces. The four profiles currently create shells with planned tool areas; they do not publish sites, expose APIs or implement CMS editing. Connecting an existing external site remains available in compatibility settings.

Creation uses @jfdevelops/react-multi-step-form 1.0.0 with module-level definitions and field renderers. Each router owns a separate form instance configured with `.withForm` outside React, so SSR requests and browser routers do not share mutable drafts. Router navigation resets drafts when entering or leaving creation and derives the library's type field from validated URL state; the flow needs no effects. Workspace choice and shared name/description answers survive type changes and Back within the open dialog; closing discards them. Drafts and request failures stay in memory without browser persistence. All profiles currently share their details fields, so there are no type-specific drafts yet. Subsequent editor work will add persisted page documents and a Home page; plugin installation moves into that editor afterward.

Project creation places an arrow-only Back control in the header and keeps only Cancel/Create in the final-step footer. The project toolbar displays the current type as a dropdown. Selecting a different type opens a confirmation dialog with a before/after diagram, preserved content/access and tool-area changes; persistence happens only after confirmation. Shared Studio support components are grouped by shell, navigation, pages, projects and forms. Interactive UI controls use pointer cursors.


Project mode keeps the workspace rail fixed to the viewport, removes its collapse control and keyboard toggle, and places project identity in the tools sidebar. On desktop, the project sidebar spans the full viewport beside the header and content; each content region scrolls independently. Rail navigation uses the same compact state as its sidebar provider so labels, icons and tooltips remain consistent. Manage project includes metadata, the current type and confirmed type changes, sharing, current grants and pending invitations. Settings are nested under the originating project/workspace route, so the underlying working environment stays mounted as settings sections change. List pages have matching settings routes; direct compatibility `/settings` links use the project list as their background. Target settings identity is validated separately from the background identity; all mutations retain their existing server-side authorization. Refresh and browser history reconstruct the overlay from its URL, and closing returns to the originating page. No database migration is needed for these refinements.


Studio owns one project creation overlay across its authenticated routes. New project links set the validated `createProject` search flag on the current path, retaining the underlying page and its view state. Creation reads the current workspace directly from workspace/project route scope. Every flow includes a second workspace-selection step with compact logo/project-count cards matching the project-type cards. Choosing a card advances directly without a redundant Continue footer. Workspace choice is a form draft; the final details header exposes both type and workspace dropdowns. New workspace in the header replaces only its dropdown with an input group and create/cancel actions; project fields remain mounted, and submission waits until that workspace edit is saved or cancelled. The dropdown and input group share fixed dimensions; validation text sits outside the control layout, and cancel precedes create and restores the dropdown without saving. Shared workspace/project name and description validators provide actionable messages without changing accepted values. Inline workspace creation expands a form card alongside the workspace choices and uses the normal authorized workspace mutation without leaving the selection screen, selects the saved workspace and advances to details. Created workspaces persist independently if the project flow is cancelled. An explicit workspace-menu action can choose another target without changing the background route or adding resource identity to search parameters. Cancellation and Back close or navigate the overlay without visiting a workspace page. Existing workspace creation deep links remain compatible. Creation drafts are reset when a new flow is explicitly started or the current flow is left.


Feedback controls mount after their browser storage initialization, avoiding interactions with streamed markup before the tools are ready. Silent version refresh checks also wait for hydration before inspecting login fields. Browser tests wait for hydrated controls before asserting that settings preserve DOM nodes, and setup navigation waits for DOM readiness plus the explicit hydration marker rather than optional development resources. Settings type confirmation uses `confirmType` independently of workspace create/delete panels, preserving confirmation across nested settings routes. No authorization or storage contract changes are involved.


The shared page-error retry action is a React component. React Layout render callbacks may run outside React component rendering, so they compose the action instead of calling router hooks directly. A failed background query after session expiry can therefore show its error state while preserving navigation to sign-in, rather than crashing the root error boundary. Retry callbacks and server-side authorization are unchanged.


Silent auth refresh is owned by each auth form rather than the parent auth route. The form passes its hydration readiness to the version check, which reruns when that readiness changes. This prevents a fast version response from permanently skipping refresh while a separately loaded login or signup form still has disabled fields. Existing checks for entered or autofilled credentials, focused fields and one refresh per version remain in place.

Workspace, project and Appearance settings use shared composable UI primitives for sections, titles, groups and rows. Controls sit beside their labels and descriptions in wide groups and stack according to group width in narrow layouts. Detail pages rely on the resource breadcrumb instead of a second large title; unavailable-resource states retain their explanatory heading. Existing form submission, access management, icon/image controls, appearance persistence and origin-preserving settings routes keep their contracts. This is a presentation change with no storage migration.
