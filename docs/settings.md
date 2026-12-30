# Settings and dynamic composition

Marketplace packages provide configurable functionality, not fixed application experiences. A shared settings engine serves platform, workspace, application, plugin, extension and AI provider settings. SDK declares schema, defaults, sections, fields, conditional visibility, validation, dynamic options/data sources, permissions and optional custom components. Platform renders, persists, validates, audits and versions settings. Defaults must produce a working installation without manual configuration unless required setup is explicitly declared.

## Studio settings layout

Workspace, project and Appearance pages share composable SettingsSection, SettingsTitle and SettingsGroup primitives from the UI package. Section headings sit above bordered groups of action rows (`plugins/ui/action-row`). Each row has a title, and can have a description and an action, which is beside them when the group is wide enough and below them in narrower groups. The authenticated overlay, resource breadcrumbs, save footer, validation and existing authorized operations remain in place. Appearance retains a keyboard-accessible shape dropdown with previews and automatic account-level persistence.

Studio mounts one settings overlay alongside the current route. In-app navigation uses validated internal settings state and TanStack Router masks such as `/settings/appearance`, `/settings/workspaces/<workspaceId>` and `/settings/applications/<projectId>`. Settings paths are never appended to the current page URL. Section changes preserve the background page and its unsaved form; closing removes the mask and restores the original page URL and view state. Refresh and browser history retain the masked navigation. Cold settings links open over the Studio start screen. Settings entry routes resolve their mask in the browser to avoid an HTTP redirect to the same visible URL. Older settings links appended to a page's URL, such as `/projects/<id>/settings/...`, are rewritten by the router to `/settings/...`, so one route opens the overlay for every settings URL. The Studio layout route loads what the overlay shows whenever the `settings` search param changes: it checks that the workspace or project named in the URL exists and is yours, so a section never renders without its data and an unavailable one shows a single unavailable message. That route, `settings/$`, never renders; it redirects into the overlay and gives settings links a typed destination.

Workspace details include a project list scoped to that workspace, with project icons, names and navigation chevrons. A project opened from this list uses its normal Projects settings URL with `fromWorkspace=<workspaceId>` as return context. The existing Projects section remains active with its usual form and breadcrumbs; an added desktop/mobile back control returns to the workspace details. Return context survives refresh and browser history, and is ignored when it does not match the project's authorized workspace. Project identity remains in the path, and all reads and mutations retain server authorization. No data migration is required.

## Studio appearance

The current Studio settings include an Appearance section at `/settings/appearance`. Choose Circular (the default), Rounded square or Square from the icon-shape dropdown, which includes a preview of each shape. Changes save automatically to the signed-in account and apply to application logos and initials throughout Studio, including navigation, cards, settings lists and icon-picker previews. Workspace pictures retain their existing shapes. Other devices read the saved choice on reload or when returning to the window. A failed save leaves the previous choice active and shows an error so the user can retry.

Appearance is an account preference, separate from workspace and application configuration. Server operations derive identity from the authenticated session and reject unknown shapes or supplied account IDs. Migration `0004` adds preference storage and append-only, execution-correlated audit events; each save and event commit atomically. Missing preferences resolve to the circular default. The remaining settings-engine contracts below describe future plugin configuration.

## Agents

The Agents section at `/settings/agents` lists the agents the person connected, each with a Disconnect button, a prompt that has an agent connect itself, and the commands to do it by hand. The list is read again on each visit, because an agent connects outside this page. [Security](security.md#agents) describes what an agent can do.

## Layers

Immutable published definition → scoped installation configuration → resolved instance. Proposed inheritance: plugin defaults, workspace defaults, application overrides, authorized user display preferences. Declare allowed override scopes per field; security policies cannot be weakened by preferences. Decide merge semantics (arrays, null, deletion, reset), extension precedence and migration behavior explicitly. Preserve user overrides across releases; distinguish default changes from explicit values. Store configuration revisions and schema version; preview effective config and reset-to-default behavior.

```ts
settings: defineSettings({
  schema: supportSchema,
  defaults: { features: { tickets: true, liveChat: false, analytics: true },
    terminology: { support: "Support" } },
  sections: { general: generalSection, tickets: resolveTicketSection },
}),
contributions: {
  management: {
    navigation: ctx => [ticketsNav, ...(ctx.config.features.analytics ? [analyticsNav] : [])],
    routes: resolveRoutes,
  },
}
```

Static and dynamic contributions coexist. Stable IDs (support.tickets, support.analytics) allow label/order/enabled overrides, replacement at supported extension points and upgrade compatibility. Resolve based on installation, dependencies, extensions, scope, permission, feature flags, surface and environment. Static identity at load; installation/dependency contributions on config/graph change; contextual visibility per request/session; reactive counts via authorized queries; strategies at execution. Cache only appropriate scope/revision/permission keyed results; no unrestricted database access in resolvers. Bound execution and detect conflicts. Dynamic visibility never replaces authorization.

## User-facing customization

Installation wizard optional, using defaults and schema-driven fields (existing multi-step form library candidate). Settings page dynamically generated, with field permissions, validation, conditional fields, dynamic options and preview. Customize navigation, widget placement/appearance, page composition, custom fields, business rules, workflows and extensions without forking. Extension settings can appear in parent plugin settings while owned and validated by the extension. Declarative safe expression rules and developer resolvers normalize to the same contribution contracts. Example `visibleWhen: { "configuration.features.analytics": true }` is illustrative, not an expression specification.

MVP: basic form controls, schema/defaults, scoped persistence, stable IDs, conditional sections, settings capability, changeset/audit and one extension settings example. Later: arbitrary custom settings components, visual editors, advanced inheritance and reactive resolution. AI can inspect schemas and propose authorized settings changes, not rewrite package code. Exact API, merge rules and resolver scheduling remain open.
