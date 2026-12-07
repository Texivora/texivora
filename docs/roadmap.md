# Roadmap — fastest path to usable MVP

The milestones below are proposed sequencing, not calendar estimates. Ship vertical slices; do not implement every future feature before the first release. Keep a private alpha usable throughout.

## 1. Central management alpha (first release)

- Bootstrap platform repo, local Cloudflare D1, migrations, auth, CI and Studio shell.
- Full workspace CRUD, including confirmed deletion with access revocation and audit retention; create/list/update applications, register external app URL and basic metadata.
- Invite a client to one application; workspace owner sees authorized apps, client sees only their app.
- Basic roles, server-side scoped authorization, minimal audit on mutations from day one.
- Structured application logging from Stage 1: server-generated correlation IDs, operation outcomes, timing, severity levels and safe error codes, with redaction tests. This is foundational work, not deferred until Stage 2.
- Acceptance: two applications and two users; direct API attempts against sibling app denied; invitation/revocation tested; dashboard usable. Deploy private alpha after security checks. No plugin/AI requirement for this release.

## 2. Cross-cutting infrastructure

Extend the Stage 1 execution/logging foundation with cross-service context propagation, audit/log viewers, retention policies, config revisions/diffs, basic changeset approval and outbox/event contracts. Acceptance: mutation traceable end-to-end, secrets redacted, stale config revision rejected, restore creates new revision. Do not build full workflow engine yet.

Sequencing refinement: build only the infrastructure required by the [first Notes proof](plugin-design.md#first-notes-slice) before and alongside Stage 3. Audit/log viewers and a permanent separate admin dashboard are deferred until needed. Bring in durable outbox delivery when a feature promises post-commit events, rather than treating every Stage 2 feature as an upfront prerequisite. Baseline audit, authorization and redaction remain mandatory.

## 3. Plugin ecosystem vertical slice

The [plugin foundation design](plugin-design.md) records the agreed headless boundaries, dynamic onboarding, SDK package responsibilities and a bounded initial Notes slice. Application composition owns presentation; plugin UI contributions are optional starters. The complete ecosystem acceptance below spans multiple subsequent slices and is not the scope of the first proof.

3A: standalone SDK v0.1, manifest, settings schema/defaults, permissions/actions/queries/events, testing contracts. 3B: registry metadata/artifacts, private publishing, immutable versions/changelogs/tags, runtime availability. 3C: package manager exact resolution, scoped installs/lock graph, basic dependency conflicts, lifecycle and capability execution. 3D: Store UI, setup/settings, dynamic navigation and stable IDs, upgrade preview/approval, audit. 3E: Notes reference plugin and small extension; SDK docs/test harness; release automation. Start with bundled trusted implementations and declarative packages unless runtime spike proves independent executable deployment feasible. No public paid marketplace or arbitrary code execution yet.

Acceptance: develop Notes with SDK only, publish private v1, discover/install, create/read scoped note, customize setting and navigation, publish v2 with changelog, detect upgrade, preview and approve, keep another app on v1, verify dependency and permission denial, audit all steps, share package with authorized workspace. Demonstrate extension settings and contribution resolution. Runtime must actually support both installed versions before claiming version independence.

The persisted Notes proof has a standalone contract in `plugins/notes`, an additive D1 migration and authenticated capability execution. Studio now has application-scoped built-in discovery, permission review and installation, installed-version/readiness verification, and a Notes screen with create/list/update and URL pagination. Discovery currently lists only built-in Notes for owners; intelligent discovery, external registry publishing and independent installed versions remain later slices. Current application clients can open installed Notes read-only. The embedded panel, plugin-defined onboarding examples and inspector remain unfinished. This does not complete Stage 3 acceptance. See [the implementation plan](../plans/notes-runtime.md).

## 4. Extensibility and Support

Complete basic extension points, settings composition, dependency/lifecycle behavior. Support ticket creation, replies, status, assignment, management inbox and authorized workspace aggregation; platform uses its own Support plugin. Acceptance: client and customer see only permitted tickets, cross-app inbox excludes unauthorized apps, settings change navigation, optional integration absent does not break plugin.

## 5. Opt-in AI harness

OpenRouter/BYOK, scoped discovery, read and approved write, audit, budgets. Acceptance: AI off leaves UI fully usable; agent cannot access sibling app, reveal key or bypass approval; approved config change uses same capability as UI. More autonomy later.

## 6. CMS and connections

Dynamic data models minimal, headless collections and publish, scoped external API/service identities and revocation. SW Mirsky proof. Acceptance: published content consumed externally, drafts private, connection revocation enforced. Decide storage model via spike.

## 7. Application runtime and forms

Versioned manifests, page/layout composition, data sources, forms and preview/publish. Reuse existing libraries. Acceptance: configure a simple client page and form without platform code change.

## 8. Booking and business operations

Contacts/services/locations/scheduling/booking, then payments, notifications, templates, calendar, workflows, documents, reviews, waitlist and exports as needed. Acceptance: configurable booking flow, capacity concurrency tests, payment ledger reconciliation, no hardcoded client-specific logic. Migrate Arielie and Dvora incrementally after parity and privacy checks.

## 9. Expansion

Isolated developer plugins, public marketplace, advanced agents, native distribution, richer visual builders, advanced automation/observability and industry plugins. Each requires its own threat model and acceptance criteria.

## Immediate implementation order

First PR: repo scaffold, environment validation, DB migration and CI. Second: identity and workspace CRUD. Third: application CRUD and scoped authorization tests. Fourth: invitations and client view. Fifth: audit and deployment readiness. Keep backlog ordered by these outcomes. No time estimates without capacity and infrastructure decisions. Support vs AI sequencing can be adjusted; both depend on stage 3 capability contracts.

Stage 1 central management is deployed with production D1, private R2, invitation-only signup and working invitation delivery. The 2026-12-03 closeout records current automated checks, a bounded production session-read check and a disposable R2 restore rehearsal. See [implementation status](stage-one.md#stage-1-closeout-evidence) for evidence and remaining operational limits, including the absence of automated image backups. This does not advance the project to Stage 2 or authorize later-stage implementation.
