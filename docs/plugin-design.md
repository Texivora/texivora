# Plugin foundation design

This specification records the plugin design agreed during planning. It describes intended behavior, not implemented APIs. Stage 1 remains deployed; the SDK repository currently contains a generated scaffold. Names and code shapes discussed in planning are provisional unless explicitly settled below.

## Agreed boundaries

Two of these boundaries have [changed since](decisions.md#2026-12-28--studio-is-built-from-plugins-that-work-together): plugins will also bring Studio's own UI, and the rules and screens for permissions will move to a plugin. The core still enforces them.

Plugins are headless contracts plus reusable business implementations. They declare capabilities, inputs and outputs, permissions, settings, data models, events and supported extension points. Applications own pages, layouts, navigation, forms and bindings to installed capabilities. Optional starter compositions create editable application configuration; installing a plugin does not inherently create a page.

The platform runtime owns authenticated identity, scope isolation, authorization enforcement, execution, persistence, audit and installation lifecycle. First-party plugins use the same public SDK and publishing/install contracts as third-party plugins. No plugin receives unrestricted database access. UI visibility and installed status never grant authority.

The SDK has its own repository and independent package releases. First-party plugins remain in the platform repository initially. Four package boundaries are agreed: framework-independent core, React bindings, framework-independent devtools and React devtools UI. Exact npm names remain provisional. Core owns plugin definitions and onboarding behavior; React supplies hooks and rendering components. Core exposes inspection interfaces without depending on devtools. Versioning, changelogs, compatibility metadata and external packed-package consumer checks are required from the first usable release; publishing is a separate authorized action.

## Identity and releases

Display names are editable and non-unique. Plugin definitions do not contain a system ID. Registration generates an immutable plugin ID once; idempotent registration retries return that identity. Tooling persists the association in project metadata and uses it for subsequent releases. Builds and imports never generate permanent identities. Unregistered local development is allowed. Copying metadata confers no publishing authority; a fork explicitly registers a new identity.

Package coordinates provide unique publishing addresses independently of display names. Publisher authorization, coordinate transfer/rename policy and metadata filename still need specification. Releases reference plugin identity; installations reference exact releases; bindings reference installation identity and stable capability or extension-point keys.

Published versions and artifacts are immutable, with unique plugin/version pairs, digests, SDK compatibility and changelogs. Mutable tags such as latest are discovery pointers and never silently upgrade an installation. Published availability and executable availability are separate. Installation revisions preserve approved release/configuration history and exact dependency resolutions. Data schema versions and migration state are separate from release versions; reverting code does not imply reversing data or external effects.

## Dynamic onboarding

Plugins optionally declare onboarding prompts. No prompts means no prompt-choice screen; platform permission review or required installation checks still apply. The plugin chooses a single form or a multistep flow and explicitly defines step boundaries. Steps and prompts have stable keys. Choices, text, numbers, toggles, resource pickers and explicit actions are proposed prompt kinds, not finalized exports.

Dynamic sources resolve application-specific data through host-provided authorized operations. A page picker requests pages editable by the current actor in the current application; no page identities are embedded in the published plugin. Conditions can depend on context and earlier answers. Dependent sources refresh when their inputs change, stale responses cannot overwrite current results, and invalid dependent answers are cleared with an explanation. Rerendering alone never clears answers.

Prompts and options support optional order. The agreed ordering algorithm uses order when present, otherwise the zero-based declaration index, sorts ascending and breaks ties by declaration index. Negative order is valid. No explicit orders preserves declaration order. This rule also applies to steps. Stable semantic keys must not rely on JavaScript integer-like property enumeration; the final representation must preserve author declaration order explicitly.

Default selection belongs to each option as default: true. For single selection, the first available default in resolved render order wins. Defaults initialize unanswered prompts and never overwrite user answers or execute actions. Multiple selection and its default semantics remain proposed. Text-field initial-value naming remains open and must be distinguished from option default selection.

Loading, empty, failed, hidden and disabled are distinct states. Submission revalidates answers, resource existence and permissions on the server. Required action completion is server-verified. Collecting answers does not perform setup side effects. Explicit action prompts can perform operations before final submission, with idempotency and explicit failure/retry behavior. Cancellation cannot promise to undo external effects.

Core will integrate the framework-independent multi-step-form library for field state and synchronous validation behind an SDK adapter. Onboarding owns conditional flow, sources, action state and navigation. The inspected form core supports subscriptions, isolated instances and asynchronous step definitions, but uses positional step keys and caches resolved steps. The adapter must retain stable SDK step identity, avoid private imports and avoid rebuilding instances on ordinary changes. Whether this requires upstream changes is an acceptance question, not a settled claim.

## Extensions and application bindings

Plugins expose explicit, versioned extension points with schemas and execution semantics. Studio configuration and developer-published extensions use the same binding contracts. Proposed point kinds include validation, transformation, provider selection and post-commit event reactions. Extensions cannot replace arbitrary internals or bypass base authorization. Custom executable behavior requires an isolated runtime; editor-entered code never runs in the trusted platform runtime.

Bindings map declared inputs and outputs, identify source and target installations, and require approved permissions. Multiple validators may compose; competing exclusive providers require explicit selection. Ordering, conflict resolution, timeouts, failure policy, cycles and recursion limits require specification. Post-commit reactions require durable publication, retry and deduplication before delivery guarantees are offered; they do not roll back a committed business mutation.

The future bot discovers these contracts and proposes the same versioned configuration changes as Studio. It cannot inject code at an arbitrary internal line of an immutable release. Named checkpoints and supported extension points determine where behavior can attach. Writes follow the same authorization and approval policy regardless of whether initiated by a person or bot.

## Collaboration and logging

Notes owns note functionality. Collaboration owns sharing invitations, participant roles and collaboration behavior, including an optional simultaneous-editing capability. Sharing and live editing remain separately selectable capabilities. Notes exposes compatible resource/document contracts so implementations can cooperate without private imports or hardcoding a publisher.

Collaboration can be selected during onboarding or enabled afterward through the same configuration operations. Installed, connected and enabled are distinct states. Enabling it may require an approved dependency installation. Disabling it must define content preservation, active-session termination and the disposition of sharing grants. The authoritative document state, content protocol, resource-level enablement and transition between ordinary saves and merged editing remain open design questions.

Studio application sharing is a future consumer after parity tests prove invitations, expiry, revocation, scope isolation and audit behavior. Platform identity and enforcement remain foundational. Document invitations must not implicitly grant workspace or sibling-resource access.

A Logging plugin provides custom rules, viewers, destinations and alerts. Baseline diagnostics, correlation, redaction and audit work without it. Custom logging uses approved structured fields and supported checkpoints/events. Inspection snapshots redact sensitive values before delivery to devtools. The bot and Studio configure identical logging bindings.

## Storage direction and open decisions

Use relational identities and join tables for publishers, packages, releases, dependencies, private access, installations, grants and extension bindings. Installations have their own durable identity and lifecycle. Validated JSON suits variable configuration and potentially plugin records; it does not replace scope constraints, indexes, relationships or transactional enforcement. These are logical entities, not authorization to create every proposed table immediately.

Keep immutable release definitions, user overrides, onboarding drafts, execution status and secret handles separate. Configuration revisions record schema version and reject stale saves; restore creates a new audited revision. Plugin business data remains scoped to installation/application independently of its current release. Removal, reinstall identity, retention and migration behavior must be settled before destructive lifecycle operations exist.

Before choosing universal shared-record storage, prove Notes CRUD with pagination, indexed ordering and optimistic concurrency, and a reservation case where concurrent requests cannot exceed capacity. The reservation test evaluates storage guarantees without implementing the Booking product. Dedicated tables versus shared records/index structures remains unresolved. D1 batches constrain transaction APIs; do not promise arbitrary interactive transaction callbacks.

## First Notes slice

Build a bounded SDK/runtime proof: a headless Notes create/list/update contract, one exactly pinned application installation, one single-form and one multistep onboarding example, an authorized dynamic resource picker, early inspection, and one synchronous validation extension. Use a small fixture host for pages; a fixture is not a delivered application builder. A minimal Notes page and embedded panel demonstrate two consumers of the same capabilities without requiring a general editor.

The implemented backend uses dedicated Notes and installation tables, one exactly pinned bundled source implementation, owner-write/client-read authorization and atomic D1 mutation/revision/audit batches. The standalone Notes package uses released SDK 0.1.0 and a host storage interface; its trusted synchronous validation callback rejects creation by throwing before persistence. These choices are recorded in the [implementation plan](../plans/notes-runtime.md) and the 2026-12-04 [decision](decisions.md). Studio discovery, installation UI, onboarding and Notes rendering remain unfinished. Universal shared-record storage and independently deployed executable packages remain open beyond this proof.

Acceptance criteria:

- An external fixture builds against the packed SDK; Notes imports no private platform services. Package versions and compatibility are explicit.
- Installation pins an exact release/digest and rejects incompatible or unavailable implementations. Disabled installation calls fail, and unapproved permissions are denied.
- Authenticated sibling-application reads/writes fail. A client cannot gain writes by changing UI bindings or request inputs. Revoked access is checked again on execution.
- Notes persistence, in-batch authorization and audit commit atomically; injected audit failure leaves no mutation. Concurrent stale updates are rejected. Pagination has deterministic tie-breaking.
- No prompts produces no choice screen. Single-form and multistep flows use the same core definitions. Partial/negative ordering, ties and competing defaults follow the agreed rules.
- Conditional steps preserve stable identity and valid answers. Dynamic source failures support retry; changed dependencies ignore stale responses; removed resources produce explicit invalid-selection feedback. Submission rechecks scope and resource validity.
- One validation extension can reject creation without partial writes. Disabling that extension restores base behavior without modifying the immutable Notes release.
- Devtools show actual resolved order, default decisions, condition explanations, source status and action correlation from the renderer's state, with sensitive values redacted.

Run applicable lint, formatting, typechecks, SDK unit/type/consumer tests, D1 isolation/concurrency integration tests and browser acceptance for the implemented renderer. Record omissions honestly. No production migration, deployment, npm publication or existing sharing replacement is included.

## Sequencing

Start with the bounded Notes proof and the infrastructure it actually needs. Audit/log viewer screens and a separate permanent admin dashboard are not prerequisites. Private registry publishing, installation UI, upgrades, durable event delivery, Collaboration, the Logging plugin, Studio sharing migration and the bot follow as independently testable slices. A full visual builder and isolated customer-code execution remain separate projects. This refines the sequencing in the [roadmap](roadmap.md); it does not claim completion of Stage 2 or Stage 3.
