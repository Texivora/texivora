# Standalone Plugin SDK and runtime

See the [plugin foundation design](plugin-design.md) for the current agreed headless boundaries, generated plugin identity, onboarding behavior and first Notes acceptance criteria. Examples below remain conceptual; their inline identity and UI contributions do not override that design.

## Agreed principles

Build the SDK at stage 3, alongside the runtime, and dogfood it for every first-party business plugin. Publish it independently with docs, tests and semantic releases. SDK defines contracts; runtime implements execution, persistence, authorization and lifecycle. No dependency on internal database/auth/hosting implementation. A universal runtime for arbitrary hosts is not an MVP goal.

Proposed packages: `@<brand>/plugin-sdk` initially; later plugin-react, plugin-testing, plugin-cli, platform-client and platform-react as justified. Separate SDK repository is preferred but not mandated; local linking/prereleases during iteration, published releases for stable consumers. The platform may keep runtime and first-party plugins in its monorepo initially.

## Conceptual API (not finalized)

```ts
export default definePlugin({
  id: 'support',
  scopes: ['application', 'workspace'],
  settings: defineSettings({ schema, defaults, sections }),
  permissions,
  dataModels,
  actions,
  queries,
  events,
  contributions: {
    management: { navigation: resolveNavigation, routes: resolveRoutes },
    application: { components: resolveComponents },
    workspace: { widgets: resolveWorkspaceWidgets },
  },
  extensionPoints,
});
```

Version belongs in generated package metadata, not the implementation. Static values and resolver functions both supported; see settings.md. SDK builders should infer config, dependencies, permission IDs, inputs/outputs and context, ideally using a Standard Schema-compatible contract (Zod/ArkType candidates). Actions declare ID, description, schema, permission, allowed scopes, effects and exposure policy. Queries are read-only. Events declare payload contracts. Lifecycle includes install, configure, upgrade, disable and uninstall; exact hooks and transaction semantics TBD.

```ts
const createNote = defineAction({
  id: 'notes.create',
  input: noteInput,
  permission: 'notes.create',
  execute: async (ctx, input) => {
    const note = await ctx.data.notes.create(input);
    ctx.logger.info('Note created', { noteId: note.id });
    await ctx.events.emit('notes.created', { noteId: note.id });
    return note;
  },
});
```

Context is injected and scoped; data, logger, events, dependencies and secret handles are controlled. Runtime validates, authorizes, traces, audits and coordinates transactions/outbox. Test harness supplies mock context and executes contracts without full platform. Contract tests ensure real runtime matches SDK behavior.

## Extension contracts

Explicit versioned extension points: slots, collections, pipelines, strategies, hooks, events, schema extensions, data sources and renderers. Examples: booking.flow.steps, booking.validation, booking.pricing, booking.confirmation, booking.appointment.actions/tabs; support.assignment.strategies and support.ticket.actions. Extensions declare dependency and target compatibility, contribute stable IDs, settings and optional UI. No arbitrary internal function replacement. Define ordering, conflict detection, fallback, failure isolation and compatibility. Allow disabling default UI and composing custom flows from the same capabilities.

## Customer-created plugins

Three tiers: declarative (models/forms/screens/permissions/actions/workflows), low-code isolated scripts, full developer SDK (backend/UI/integrations/extensions). AI-generated plugins initially declarative, draft/test/approve/publish/install. Private application/workspace packages, explicitly shared packages, eventual public marketplace. Example inventory plugin: products/suppliers/stock movements, dashboard, adjust/reorder actions, stock.low events, permissions and widgets. All eligible capabilities available through shared engine.

## Reference implementation

Notes validates install, settings, scoped CRUD, permissions, management navigation, API/AI discovery, events, audit, extension and upgrade. Add a small extension to prove cross-plugin contracts. Support is the next useful vertical slice. See roadmap.md for scope limits.
