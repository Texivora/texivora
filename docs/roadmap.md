# Roadmap — fastest path to usable MVP

The milestones below are proposed sequencing, not calendar estimates. Ship vertical slices; do not implement every future feature before the first release. Keep a private alpha usable throughout.

## 1. Central management alpha (first release)

- Bootstrap platform repo, local Cloudflare D1, migrations, auth, CI and Studio shell.
- Full workspace CRUD, including confirmed deletion with access revocation and audit retention; create/list/update applications, register external app URL and basic metadata.
- Invite a client to one application; workspace owner sees authorized apps, client sees only their app.
- Basic roles, server-side scoped authorization, minimal audit on mutations from day one.
- Structured application logging from Stage 1: server-generated correlation IDs, operation outcomes, timing, severity levels and safe error codes, with redaction tests. This is foundational work, not deferred until Stage 2.
- Acceptance: two applications and two users; direct API attempts against sibling app denied; invitation/revocation tested; dashboard usable. Deploy private alpha after security checks. No plugin/AI requirement for this release.

## Next milestone: complete static sites

This is the current milestone. Make it possible to build, publish and host a complete static site in Studio, following the [static site essentials plan](../plans/static-site-essentials.md). In order:

1. Fill a component from a variable. Done.
2. Build dynamic components from canvas designs, with named placeholders, configurable queries and field mapping. In progress.
3. Publish real collection data: a page for each item, loading on request, and Not found and Error pages.
4. Sticky elements that stay in view while the rest of the page scrolls.
5. Theme import from a file and from a website address. Done.
6. Icon packs, as the first installable plugins. In progress.
7. Links inside text and hover designs.
8. Custom domains.
9. Let an agent create and edit themes over MCP, as the start of the [agents and chat plan](../plans/agents-and-chat.md).

[Plans](../plans/README.md) lists every plan, where each stands, and where to continue.

Acceptance: a multi-column page with cards from a collection, built only in Studio, is served on a custom domain.

## Done: project foundation and application builder

The builder direction in [product](product.md) supersedes the earlier dashboard-first sequencing. PR #42's plugin management UI was closed; the persisted Notes backend remains available as a runtime proof.

The project foundation adds project profiles, additive storage, authenticated creation and revision-checked type changes, workspace project navigation, a multistep creation dialog and compact project workspaces. Existing application identities, grants, icons and external URLs are retained. Legacy application links redirect to project routes; compatibility settings and server APIs keep their existing paths/names. Application and static-site profiles now include the draft page editor described below; CMS and API profiles retain their project shells. Unsupported Notes execution is disabled while retaining data.

The application editor foundation persists a starter Home page and scoped versioned documents, with page creation/renaming, rectangle/circle/text drawing, free placement and drag/resize, numeric geometry and spacing with units, an inspector, layer controls and draft preview. Page identity is in the route; element selection, preview, inspector visibility and page creation are validated URL state. Saves retain immutable revisions and commit with audit, rejecting stale or sibling writes. Unsaved drafts survive settings overlays and require an explicit discard before leaving. Application and Static site enable the editor; CMS and API pause access while preserving documents. Page, Overview and two-pane Split view share the same documents, with automatic fit and modifier-wheel zoom. One global Studio header combines scrollable tabs, search, page selection and contextual actions. Global commands create projects/workspaces/pages; shortcuts cover saving, sharing, settings, sidebars and zoom, with a Settings keybinding reference. Closing every tab shows a start screen with recent session projects. Global Studio tabs retain in-memory page drafts across project/pane switches. Overview board positions remain stable across activation and support dragging; element drags stay inside page bounds. Canvas project navigation is hidden until pinned or previewed from the rail. Shift selection, group drag and context actions reuse validated document mutations. TanStack hotkeys select tools and toggle the inspector, with native keycap formatting. The landing-page builder slice adds document version 3 with layer names, groups, appearance and typography, content-sized scrollable pages and page/URL click actions, plus a Layers hierarchy, Ctrl/Cmd-click and Shift-marquee selection, snapping guides, Overview page moving, panning, adding and deleting, and Split pane page selection. Animations are not supported yet. See [the editor contract](architecture.md#draft-page-editor).

Publishing is implemented, following the [static site publishing plan](../plans/static-site-publishing.md): owners publish saved pages as an immutable release served by a separate sites Worker on `*.texivora.app`, can publish on every save, and can download any release as a zip to host elsewhere. Production publishing is on, with sites on `*.texivora.app` ([setup](operations.md#published-sites)).

Page documents moved to the platform-neutral format of the [platform-neutral documents plan](../plans/platform-neutral-documents.md), with auto layout, project theme tokens, size-class overrides and adaptive layouts. The [composable projects plan](../plans/composable-projects.md) replaced fixed project types with parts (web app, backend, mobile app, extension). The [data binding plan](../plans/data-binding.md) added collections in the Backend part and the Data screen, and the [page data plan](../plans/page-data.md) and [components plan](../plans/components.md) added development and live data, queries, variables, automatic states, components and lists filled from data, with published sites following live data. What is left of them is in the static sites milestone above. Form inputs and writes from published sites follow in their own plan.

Plugins start inside the static sites milestone: icon packs, which contain only data, bring the first editor plugin contributions, installation and pinning. After it, define SDK `targets` on top of the publishing build model, then bring the existing Notes contract into pages. Do not infer compatibility from display names or expose plugin operations implicitly.

## 2. Cross-cutting infrastructure

Extend the Stage 1 execution/logging foundation with cross-service context propagation, audit/log viewers, retention policies, config revisions/diffs, basic changeset approval and outbox/event contracts. Acceptance: mutation traceable end-to-end, secrets redacted, stale config revision rejected, restore creates new revision. Do not build full workflow engine yet.

Sequencing refinement: build only the infrastructure required by the [first Notes proof](plugin-design.md#first-notes-slice) before and alongside Stage 3. Audit/log viewers and a permanent separate admin dashboard are deferred until needed. Bring in durable outbox delivery when a feature promises post-commit events, rather than treating every Stage 2 feature as an upfront prerequisite. Baseline audit, authorization and redaction remain mandatory.

## 3. Plugin ecosystem vertical slice

The [plugin foundation design](plugin-design.md) records the agreed headless boundaries, dynamic onboarding, SDK package responsibilities and a bounded initial Notes slice. Application composition owns presentation; plugin UI contributions are optional starters. The complete ecosystem acceptance below spans multiple subsequent slices and is not the scope of the first proof.

3A: standalone SDK v0.1, manifest, settings schema/defaults, permissions/actions/queries/events, testing contracts. 3B: registry metadata/artifacts, private publishing, immutable versions/changelogs/tags, runtime availability. 3C: package manager exact resolution, scoped installs/lock graph, basic dependency conflicts, lifecycle and capability execution. 3D: Store UI, setup/settings, dynamic navigation and stable IDs, upgrade preview/approval, audit. 3E: Notes reference plugin and small extension; SDK docs/test harness; release automation. Start with bundled trusted implementations and declarative packages unless runtime spike proves independent executable deployment feasible. No public paid marketplace or arbitrary code execution yet.

Acceptance: develop Notes with SDK only, publish private v1, discover/install, create/read scoped note, customize setting and navigation, publish v2 with changelog, detect upgrade, preview and approve, keep another app on v1, verify dependency and permission denial, audit all steps, share package with authorized workspace. Demonstrate extension settings and contribution resolution. Runtime must actually support both installed versions before claiming version independence.

The [plugin-first Studio plan](../plans/plugin-first-studio.md) says how plugins fit together, and how Studio and its roles become plugins. Its first step, plugins that build on each other, is built.

The first persisted Notes backend now has a standalone contract in `plugins/notes`, an additive D1 migration and authenticated install/list/create/update operations. It executed one exactly pinned bundled source implementation, which `plugin.run` for [any plugin](decisions.md#2026-12-29--the-backend-runs-any-plugins-server-code) replaced, with owner-write/client-read authorization and atomic note/revision/audit batches. This does not complete Stage 3 acceptance. The earlier dedicated Notes management UI is superseded by the builder priority above; private registry publishing and independent installed versions remain later slices. See [the implementation plan](../plans/notes-runtime.md).

## 4. Extensibility and Support

Complete basic extension points, settings composition, dependency/lifecycle behavior. Support ticket creation, replies, status, assignment, management inbox and authorized workspace aggregation; platform uses its own Support plugin. Acceptance: client and customer see only permitted tickets, cross-app inbox excludes unauthorized apps, settings change navigation, optional integration absent does not break plugin.

## 5. Opt-in AI harness

OpenRouter/BYOK, scoped discovery, read and approved write, audit, budgets. Acceptance: AI off leaves UI fully usable; agent cannot access sibling app, reveal key or bypass approval; approved config change uses same capability as UI. More autonomy later. The goal is a builder that a person's own agent can control fully, over MCP or from a chat in Studio with their own OpenRouter account. The [agents and chat plan](../plans/agents-and-chat.md) has the steps, and its theme tools come first, then building pages from the person's own agent, then the chat.

## 6. CMS and connections

Dynamic data models minimal, headless collections and publish, scoped external API/service identities and revocation. Acceptance: published content consumed externally, drafts private, connection revocation enforced. Decide storage model via spike.

## 7. Application runtime and forms

Versioned manifests, page/layout composition, data sources, forms and preview/publish. Reuse existing libraries. Acceptance: configure a simple client page and form without platform code change.

## 8. Booking and business operations

Contacts/services/locations/scheduling/booking, then payments, notifications, templates, calendar, workflows, documents, reviews, waitlist and exports as needed. Acceptance: configurable booking flow, capacity concurrency tests, payment ledger reconciliation, no hardcoded client-specific logic. Two businesses with different booking flows run on the same plugins. Moving an existing application to the platform is incremental, after parity and privacy checks.

## 9. Expansion

Isolated developer plugins, public marketplace, advanced agents, native distribution, richer visual builders, advanced automation/observability and industry plugins. Each requires its own threat model and acceptance criteria.

## Immediate implementation order

First PR: repo scaffold, environment validation, DB migration and CI. Second: identity and workspace CRUD. Third: application CRUD and scoped authorization tests. Fourth: invitations and client view. Fifth: audit and deployment readiness. Keep backlog ordered by these outcomes. No time estimates without capacity and infrastructure decisions. Support vs AI sequencing can be adjusted; both depend on stage 3 capability contracts.

Stage 1 central management is deployed with production D1, private R2, invitation-only signup and working invitation delivery. The 2026-12-03 closeout records current automated checks, a bounded production session-read check and a disposable R2 restore rehearsal. See [implementation status](stage-one.md#stage-1-closeout-evidence) for evidence and remaining operational limits, including the absence of automated image backups. This does not advance the project to Stage 2 or authorize later-stage implementation.
