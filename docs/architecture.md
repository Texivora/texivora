# Architecture and infrastructure

## System boundaries

```mermaid
flowchart TD
  UI[Studio / customer UI / SDK / API / AI / workflows] --> C[Capability engine]
  C --> P[Plugin runtime and extension resolution]
  C --> D[Data and integration services]
  P --> K[Kernel: identity, scopes, grants, events, jobs, secrets]
  D --> K
  R[Registry and package manager] --> P
  S[Settings and composition engine] --> P
  K --> O[Audit, tracing, changesets]
```

Kernel owns identity, workspace/application lifecycle, authorization, resource scope, execution context, events, jobs, secrets and infrastructure. Capability engine validates inputs, authorizes, executes, logs and returns typed results. Plugin runtime resolves installed releases, dependencies, extensions and lifecycle. Settings engine provides validated configuration and contributions. Application runtime renders optional frontend surfaces from versioned manifests. Integration engine manages external connections, webhooks and service identities. Workflow engine consumes events and invokes capabilities. AI harness discovers permitted capabilities through the same engine.

## Backend

`packages/backend` holds all server logic as Effect services. Studio may import only `@texivora/backend/private`, from its server code. Private operations live in `src/private/operations`, one file per category, and are called as `operations.{category}.{action}`. Each is built with `define.member(name)` or `define.anonymous(name)`, an optional `.input(schema)` and `.run(effect)`; without `.input` it accepts no input. Names are registered once in `src/operations/schema.ts` with `registerOperations(name, ...permissions)`; an unregistered name throws `InvalidOperatorError`, and a name does not grant access. Member operations get the signed-in user from the session. `@texivora/backend/public` is empty: an operation is public only when it is added there. ESLint enforces these imports.

Services are built for each request. Expected failures are typed errors. Permission errors keep their message; every other failure reaches the browser as one generic message.

## Deployment boundaries

Proposed boundaries, not mandatory separate services. Only Website and Studio exist in code; add another Worker when a feature needs it. Do not scaffold it earlier.

| Worker            | Domain                     | Account  | Responsibility                                                                                                            | Build when                                 |
| ----------------- | -------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| texivora-website  | texivora.com               | Personal | Landing page, marketing, pricing, features and blog.                                                                      | Now                                        |
| texivora-studio   | studio.texivora.com        | Personal | Workspace and application management, dashboards, marketplace, plugin configuration, AI assistant and hosting management. | Now                                        |
| texivora-jobs     | None                       | Personal | Background jobs, scheduled tasks, workflows, notifications and infrastructure provisioning.                               | Background operations are needed           |
| texivora-registry | registry.texivora.com      | Personal | Plugin publishing, package distribution, version resolution, changelogs and dependencies.                                 | Plugin SDK and marketplace stage           |
| texivora-docs     | docs.texivora.com          | Personal | User guides, developer and Plugin SDK documentation, and API references.                                                  | Plugin SDK stage                           |
| texivora-api      | api.texivora.com           | Personal | Public APIs, integrations, client SDK requests, webhooks and programmatic access.                                         | External integrations and public API stage |
| texivora-runtime  | *.texivora.app             | Hosting  | Renders applications from published configurations, themes, pages and plugins.                                            | Application builder stage                  |
| texivora-dispatch | Hosting entry point        | Hosting  | Routes requests to customer Workers with Workers for Platforms.                                                           | Advanced hosting stage                     |
| Customer Workers  | Assigned or custom domains | Hosting  | Customer applications with their own source code.                                                                         | Advanced hosting stage                     |

Customer code runs in a dedicated Texivora Hosting account so it never shares an account with Studio data. Website has no data bindings or secrets. Session cookies are host-only on Studio; never set them on the parent domain.

## Proposed stack

Stage 1 uses React, TanStack Start/Query/DB/Form, Tailwind v4, React Layout and create-error. TanStack Form is required for forms; Multi-step Form will be added when a flow needs multiple steps. TypeScript, Drizzle, Cloudflare D1 (SQLite) and Better Auth provide the initial server stack; pnpm, the existing Vite+ toolchain and Playwright provide development and testing. Shared shadcn/ui components, hooks and theme styles live in `packages/ui` and are used across the application. Prefer those components to hand-written native controls. React Layout defines separate auth and Studio layout families, with dedicated login/signup routes. Hono is unnecessary for the initial Start server functions. Cloudflare Workers is the verified local/build target. R2 provides private workspace images. Queues and Workflows remain deferred until required; Hyperdrive is not used by the D1 target. D1 uses SQLite. KV is only suitable for appropriate non-sensitive cache; Durable Objects require a concrete coordination need. D1 bindings, atomic batches, recovery and production limits still require validation. Convex migration is motivated by anticipated cost/control, not a measured cost comparison; replace reactive queries, scheduled work and sync deliberately.

## Data model (logical, not finalized SQL)

Core: users, workspaces, memberships, applications, application_versions, domains, roles, permissions, role_permissions, access_grants, invitations, service_identities, connections, integration_credentials, audit_events, changesets, executions, outbox_events. Registry and installations: see registry.md. Settings: scoped configuration revisions, overrides and effective snapshots. Plugin-owned tables or validated dynamic models carry application/workspace scope. Use scope-aware foreign keys and indexes; avoid cross-scope joins without explicit authorization. D1 has no PostgreSQL RLS or transaction-local actor context. Server-derived scope and checked authorization within atomic write batches enforce tenant access; trusted binding access is not row-level isolation. Dynamic model storage (typed tables vs JSONB vs hybrid) is an open decision. Do not give plugins unrestricted SQL.

## Headless and connections

An application need not have a frontend. CMS can expose public explicitly published content or private scoped APIs. Application connections grant specific capabilities to a consumer service identity; external integrations use scoped keys or OAuth. Never ship private keys in browser code. Example: SW Mirsky CMS supplies books to a separately hosted site or an authorized platform application. A future typed client might expose `client.cms.collection("books").list()`; React hooks and generated types follow. Page builder data sources can map authorized plugin queries or external API fields to components. Connections are revocable, audited, and not implicit cross-application access.

## Distribution

Versioned application manifests describe routes, layout, components, data sources and configuration; deployment is separate from application identity. PWA first; later Capacitor mobile and Tauri desktop are candidates for branded native builds. Signing, app-store policies, remote code constraints and distribution economics are unverified. Register existing external apps before attempting to host or rebuild them.

## Draft page editor

The editor has one project header for the page name, save state, Save and project type. Project management and sharing live in the final header action, an icon-labeled overflow menu. Canvas tools float at the bottom, independent of canvas scrolling. The docked inspector composes the shared shadcn Sidebar, SidebarHeader and SidebarContent within the editor. Its URL state controls visibility independently of the workspace sidebar. Collapsing the inspector exposes a floating tool rail with quick properties and a dock action. Both inspectors edit the same TanStack Form draft. Callback-ref header slots keep native form controls associated with their original form while rendering them in the shared header.

Studio edits drafts at `/projects/$projectId/pages/$pageId`. The project sidebar lists pages and offers creation. Rectangle, circle and text tools arm placement: pointer drag chooses position and dimensions; a click uses a starter size. React DnD moves elements; eight handles resize them, with circle drawing/resizing constrained to equal pixel dimensions. React DnD uses an HTML5/touch backend pipeline, scoped rectangle drop targets and a floating drag preview. Pointer capture keeps drawing/resizing active outside the original element; cancellation discards transient geometry. Dropping a node onto a compatible rectangle reparents it, excluding its descendants. Free layout uses pixel coordinates; optional horizontal/vertical layout uses gap and padding. Width, height, gap and padding accept numeric px, %, rem, em, vw and vh values. Root percentages use the design board's 1200 by 800 reference; child percentages use their parent rectangle. Moving keeps length units, and resizing scales their numeric values using measured geometry. Shapes may carry plain text; functionality/action binding remains subsequent work.

Page view shows one board. Overview lays out the project's saved boards alongside the active draft; Split view lets the owner choose up to eight companion pages. Open on a companion focuses its dedicated page route, with the existing unsaved-draft guard. Canvas view, companion IDs and zoom are validated search state and survive refresh and Back. Other boards use the same authorized page reads, show loading/errors independently, and never supply authorization from URL IDs. V selects, R draws rectangles, O draws circles, T draws text, Escape returns to selection, Mod+Enter toggles preview, and Mod+Alt+B toggles the right inspector through TanStack Hotkeys. Text-entry controls retain letter keys and active dialogs retain shortcuts. Editor presentation parses the current location through the same Zod search schema, so inspector/search changes render from the URL immediately while route checks finish. Session and server authorization checks are unchanged.

The kernel validates schema-version-2 documents with stable element IDs, one root rectangle, rectangle-only parents and an acyclic connected tree. Dimensions/spacing are finite, nonnegative and bounded; width and height must be positive. Documents remain bounded to 100 elements, 12 container ancestors and 128 KiB of serialized UTF-8 (version 1 inputs retain their 64 KiB limit). Version 1 reads convert containers into rectangles and buttons into labeled rectangles, preserving text, IDs, hierarchy, layout and numeric equivalents of old spacing. Empty legacy starter pages open in free layout. Conversion does not update stored history; saving appends a version 2 revision. Old runtimes cannot read new version 2 saves, so a code rollback must retain the version 2 reader. Text renders as React text; no HTML, scripts, arbitrary CSS or customer code is evaluated. TanStack Form owns unsaved content; URL search owns element selection, preview, inspector state and page creation. A blocker protects drafts when leaving a page or changing project profile. Nested settings preserve the mounted editor.

Migration `0007_page_documents.sql` adds project page metadata and immutable page revisions. Existing projects receive a Home page; an insert trigger creates the same default for future projects, including legacy application creation paths. The Home page uses its project ID as its stable page ID in its own table. All project types retain this dormant default; only Application and Static site currently enable page access. A type change does not migrate or delete page content.

Private `pages.list` and `page.read/create/save` operations derive the actor from the session, require ownership of the active workspace, and check the current project profile. Client application grants permit existing project metadata access but do not grant access to draft page documents. Reads scope page and project together. Mutations recheck ownership, profile and expected revision inside the atomic D1 batch; each save updates metadata, inserts an immutable document/name snapshot and inserts correlated audit together. Concurrent saves with the same revision cannot both succeed. On conflict the draft stays in the form until the owner explicitly reloads saved content. Revision history is retained in storage; revision restore and history browsing remain later work. There is no production migration in this implementation session.
