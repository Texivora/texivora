# Persisted Notes implementation plan

This is the implementation plan for the bounded first Notes proof in docs/plugin-design.md. SDK 0.1.0 is released. CI and release-pipeline changes are outside this workstream. The existing uncommitted planning documents are preserved.

## First implementation boundary

Keep the Notes contract and reusable implementation in a standalone workspace package, plugins/notes. Pin @texivora/plugin-sdk to 0.1.0 from npm. The package imports only the public SDK and its declared validation dependency; it never imports backend, database, kernel or Studio. Use a narrow host-supplied persistence interface so the same implementation can execute in a fixture and in the platform. Keep authorization and transaction ownership in the backend.

Start with plain-text title/body create, list and update capabilities. Collaborative rich-text editing remains a later integration. Render a minimal dedicated Notes page and an embedded panel from the same capabilities; React adapter hooks expose state while the application owns markup. A fixture page picker demonstrates onboarding without claiming a general page editor exists.

## Runtime decisions for the proof

- Bind every execution to an authenticated actor and an application-scoped installation resolved on the server. Never accept an actor, workspace or permission grant from plugin input.
- Pin the installation to an exact registered executable release, artifact digest and SDK compatibility declaration. Use a bundled trusted executable map for the proof. Reject unavailable, incompatible or disabled installations before execution; do not claim arbitrary package loading or a registry.
- Use dedicated installation and note tables. The bounded proof stores the two approved read/write permissions as installation flags; application membership continues to use the existing grant join table. Each note belongs to an application and installation; constrain those relationships so a note cannot reference an installation from another application. Use opaque IDs rather than display names for relationships.
- Owners can create/update and read notes. Current application clients can read only. Check current application membership, installation status and approved capability permission on every call. Revocation takes effect on the next call.
- Reuse Database.commit: authorization assertions, revision assertions, mutation and audit insertion run in one atomic D1 batch. Preflight authorization improves errors but never substitutes for the in-batch assertion. A failed audit insertion leaves no note mutation.
- Updates require the expected integer revision. Assert it inside the batch, increment on success and reject stale writes. Scope every query by the resolved application and installation.
- List with bounded pagination ordered by creation timestamp and ID as a deterministic tie-breaker. Validate cursors; cursors never confer access.
- Expose one synchronous, typed before-create validation extension. Throwing rejects creation before persistence. The SDK fixture supplies this trusted callback; persisted extension selection and arbitrary customer code are outside the backend adapter. Omitting the callback restores the unchanged base implementation.
- Keep release/configuration revisions distinct from note-data revisions. No automatic upgrades, destructive uninstall, data migration rollback or production deployment belongs in this proof.

## Delivery sequence

1. Standalone Notes contract/implementation and fixture tests against SDK 0.1.0. Prove input/output validation, create/list/update behavior and the validation extension without platform imports.
2. Additive D1 schema and backend runtime adapter. Prove scope isolation, permission denial, disabled/unavailable installations, atomic audit failure and concurrent revision conflicts with Miniflare integration tests.
3. Wire private authenticated capability transport, the Notes route and embedded panel. Exercise owner/client behavior, revoked access and URL navigation. Connect authorized fixture resources to onboarding and retain the early inspector.
4. Update the roadmap and decision register with tested final APIs and compatibility consequences. Add package changesets and open dependent PRs in implementation order.

## Completion evidence

Run repository lint, formatting, typechecks, relevant unit tests, D1 integration tests and browser acceptance. Verify the Notes package has no private platform imports and that both UI consumers invoke the same registered capabilities. Record checks not run and operational limitations. No production migration, deployment, registry publishing or sharing replacement is authorized by this plan.

## Backend implementation status

The standalone contract and D1 adapter are implemented. `Notes.installNotes` pins the single bundled source fingerprint and SDK 0.1.0; `Notes.executeNotes` executes the SDK contract with session-derived actor scope. The private operations expose install, list, create and update. Notes writes assert current authorization and expected data revision in the same D1 batch as the mutation and execution-correlated audit event. The adapter deliberately rejects any release identity other than the bundled implementation; the fingerprint identifies its source snapshot, not a registry-published artifact.

The SDK currently hides storage failures behind its execution error, so stale updates are rejected safely but the transport does not yet expose a dedicated conflict response. No migration has been applied to production by this workstream.

## Studio installation and use

Studio provides an application Plugins page, a dedicated plugin installation review route and an installation-scoped Notes route. Discovery is restricted to built-ins, initially Notes, for every application; intelligent suggestions and registry search are deferred. Owners review the exact version and requested read/write permissions. Installation submits the reviewed release pin and explicit approval of both permissions; the backend rejects unknown IDs, versions and digests. Notes defines no onboarding prompts, so installation adds no plugin-specific choice screen.

The installed list distinguishes ready, disabled, unavailable implementation and missing read permission. Opening Notes rechecks the installation, and capability execution continues to enforce authorization independently of the UI. Clients see installed plugins without owner discovery/install controls and can read Notes only. Application and installation identity remain in route parameters, with bounded pagination cursors in validated URL search. Note drafts and their original revisions remain local; background refetches do not silently advance a draft's expected revision. Failed saves retain the draft.

The embedded panel, configurable onboarding examples, inspector, lifecycle management and external registry remain later slices. This change adds no schema migration, production deployment or package publication.
