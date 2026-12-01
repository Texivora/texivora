# Stage 1 implementation status

The local central-management slice implements workspace and application create/list/update, external URLs and descriptions, email/password identity, application-only client invitations, revocation and minimal mutation audit. Stage 1 is not production-ready until the remaining release gates below are validated. No later-stage business functionality is implemented.

## Current boundaries

- `apps/studio`: TanStack Start routes, feature UI, forms, request-local composition, application orchestration and server-only SQL services. Operations are declared once as validated server functions; there is no separate external API or general capability engine yet.
- `packages/kernel`: framework-independent authorization policy, input contracts and create-error domain errors. It does not import React, Cloudflare or database implementations.
- `packages/database`: PostgreSQL connection factory, Drizzle schema and committed migrations. It has no browser consumer.
- `packages/ui`: shared shadcn components, hooks, `cn`, theme tokens and global styles. Studio imports components through explicit package exports.
- `tests/e2e`: the owner/client management journey, including a direct sibling write attempt under the client's session.

The proposed directory layout remains a target. Repository interfaces and additional kernel lifecycle services should move across package boundaries when an actual reusable service needs them; this slice avoids an unused generic repository/unit-of-work layer. Studio's server functions and SQL services are guarded with the framework's server-only boundary, and lint restricts database/infrastructure imports in client modules. Domain authorization remains independent of transport and persistence.

## Implemented access model

Email verification is temporarily disabled at the user's request. Signup signs the user in immediately, and login and invitation acceptance do not gate on `emailVerified`. The existing auth schema keeps that field for future use; it is not artificially marked verified. Invitation email matching, token expiry, single use, scope checks and revocation still apply.

A workspace has one owner. That owner can manage and share applications in that workspace. An application grant gives an authenticated user the fixed client role, which permits read access only. Application clients are not added to workspace membership. Workspace listing returns owned workspaces only; application listing filters by ownership or explicit grants. Every server operation rechecks current authenticated identity and persisted access; UI visibility is not enforcement. No ownership transfer, group membership or custom role editor is included.

Invitations expire after 48 hours, bind to a normalized recipient email, store a SHA-256 token hash, and require an authenticated matching email address. Acceptance locks the invitation row and creates the grant and audit event atomically. Replays, revoked/expired invitations, wrong recipients and concurrent double acceptance are rejected. Revoking client access also invalidates outstanding invitations for that recipient/application. Tokens travel in email link fragments and POST request bodies rather than server-request URL parameters. Email delivery failure revokes the new invitation; durable delivery retries/outbox remain Stage 2 work.

Successful domain mutations and minimal audit records commit in the same transaction. Records contain actor, workspace/application scope, operation, execution ID and timestamp; operation names describe successful outcomes without copying names, descriptions, emails, tokens or other payloads. Database constraints enforce matching audit application/workspace scope. Failed requests produce structured failure codes and an execution ID without raw errors or inputs. There is no audit viewer, configuration history or general tracing engine yet.

## Client data and forms

The sidebar header contains the workspace switcher without a logo or alpha badge. Its menu lists owned workspaces, All applications and Manage workspaces. Sidebar navigation contains actual applications from the selected workspace; each link opens its dedicated application route and highlights the active application. Workspace selection comes from the workspace path, or from an authorized application's workspace when viewing that application's page. Clients retain access to shared applications without gaining workspace metadata or membership. The former Applications/Workspaces sidebar buttons are removed; workspace management is accessible through the switcher.

Pages and resource identity use dedicated routes: `/studio/applications`, `/studio/applications/:applicationId`, `/studio/workspaces` and `/studio/workspaces/:workspaceId`. `/studio` supplies the authenticated persistent React Layout shell and redirects its index to the applications overview. Within-page search parameters control views: `editor=new` on the workspace overview creates a workspace; `panel=edit` or `panel=create-application` on a workspace opens its settings or application registration; `panel=edit` or `panel=sharing` on an application opens its editor or sharing. IDs no longer travel in workspace/editor/share search parameters. Refresh and browser history restore routes and panels using authorized data. Form drafts, passwords, invitation tokens, errors and pending status stay out of search parameters.

TanStack Query transports authenticated queries. TanStack DB's Query collection powers the application list and live ordering; collection/query keys include actor identity, collections are not persisted, and the application list refreshes periodically. Mutations wait for server authorization and persistence before refetching. No offline writes, automatic cross-tenant synchronization or optimistic authorization is claimed. Sign-out clears Query state. TanStack Form owns all current forms, using shadcn Field, FieldError and input components. React Layout defines a persistent auth shell with distinct login/signup resources and a persistent Studio shell with workspace/application resources. `/login` and `/signup` are dedicated routes. App-specific layout definitions stay in Studio; reusable presentation primitives live in `packages/ui`. Multi-step Form is deferred because current editors are single-step forms.

## Remaining private-alpha release gates

- Select production PostgreSQL, verify Workers/Hyperdrive connectivity and measure transaction/pooling behavior, latency and cost.
- Configure and validate production invitation delivery when external email infrastructure is ready. The Cloudflare binding adapter is implemented and tested with a fake binding, but remains inactive; actual domain setup, delivery and provider failure behavior are not validated.
- Validate production session/cookie configuration, trusted IP handling and durable rate limiting; the current Better Auth limiter is not a production distributed rate-limit guarantee.
- Decide and test PostgreSQL RLS defense in depth with transaction-local scope and pooled connections. Local runtime now uses a restricted non-owner role with insert-only audit access; provision and validate equivalent production roles before alpha. Current tenant isolation still relies on server policy, scoped queries and database constraints.
- Validate backups/restore, retention, environment separation and a deployment smoke test. No deployment or production migration has been performed.
- Resolve development-only React Layout inspection-attribute hydration warnings if still present with the selected release; production behavior must also be checked independently.

Stages 2–9 remain deferred as described in [roadmap](roadmap.md). SDK/registry, plugins, AI, generalized settings/changesets/events, CMS, runtime rendering, booking and client migrations are not prerequisites for this local management slice.

## Public site and delivery readiness

The public homepage at `/` introduces the current management alpha using the shared Texivora brand and shadcn components. Studio is a protected layout route at `/studio`, with applications at `/studio/applications` and workspace management at `/studio/workspaces`, plus dedicated resource routes. Login, signup and invitation acceptance enter Studio. The previous workspace/editor/share resource-selection search parameters are replaced by path identity; old bookmarked query links should be updated. No database migration is required.

Shared page UI uses composable Page, PageHeader, PageHeading, PageTitle, PageDescription, PageActions and PageContent primitives. Each accepts native element props, children and className so routes control markup, content and placement. The former fixed Page title/description/actions API is removed; the authenticated shell remains shared while route-owned primary components stay inline.

Email delivery supports disabled, local Mailpit and explicitly enabled Cloudflare modes. No production binding or sender is configured in the repository. Existing loopback Mailpit configurations continue capturing invitations locally, while environments with no delivery settings reject sending. A delivery failure continues revoking the newly created invitation. Email verification remains disabled independently of transport readiness.
