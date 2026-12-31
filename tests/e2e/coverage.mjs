// Which source files each browser spec covers, for choosing the specs a change
// needs (selectSpecs in scripts/affected.mjs). A changed file runs every spec
// that claims it. When no spec of the app it belongs to claims it, that app's
// whole suite runs, so a missing entry costs time, never coverage.
//
// Claim a file only for every spec that exercises it. A claim from a spec of
// the file's own app replaces that app's whole suite, so a claim that misses a
// spec skips it until main, which always runs whole suites. A claim from another
// app's spec only adds that spec.
const componentPropEditor = [
  'apps/studio/src/routes/_studio/projects/-components/editor/components/props-editor.tsx',
  'apps/studio/src/routes/_studio/projects/-components/editor/components/prop-details.tsx',
  'apps/studio/src/routes/_studio/projects/-components/editor/components/prop-drag.tsx',
  'apps/studio/src/routes/_studio/projects/-components/editor/components/prop-placement.ts',
];

// Images and variables are both dropped on the canvas.
const contentDrop = [
  'apps/studio/src/routes/_studio/projects/-components/editor/canvas/content-drop.ts',
];

// With the plugin that draws them, and without it.
const notices = [
  'apps/studio/src/routes/_studio/-components/shell/notices.tsx',
  'apps/studio/src/routes/_studio/-utils/notices.ts',
  'plugins/notifications/**',
  'apps/studio/src/routes/_studio/-components/plugins/plugin-failure.tsx',
];

export const coverage = {
  'access.spec.ts': [
    'plugins/permissions/**',
    'apps/studio/src/routes/_studio/applications/-components/person-role.tsx',
    'apps/studio/src/routes/_studio/workspaces/-components/plugin-settings.tsx',
  ],
  'files.spec.ts': [
    'plugins/files/**',
    'plugins/file-viewers/**',
    'plugins/latex/**',
    'plugins/ui/viewer/**',
    'apps/studio/src/routes/_studio/-utils/plugin-files.ts',
    'apps/studio/src/routes/api/projects/$projectId/plugin-files/**',
  ],
  'autosave.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/publish/site-details.tsx',
  ],
  'content.spec.ts': [
    'apps/studio/src/plugins/content-screen/**',
    'packages/backend/src/services/page-contents.ts',
    'packages/kernel/src/page-contents.ts',
  ],
  'assets.spec.ts': [
    'apps/studio/src/plugins/assets-screen/**',
    'apps/studio/src/routes/_studio/projects/-components/assets/uses.tsx',
    'apps/studio/src/routes/_studio/projects/-components/assets/view-options.tsx',
    'apps/studio/src/routes/_studio/projects/-utils/asset-view.ts',
    'packages/backend/src/services/asset-uses.ts',
  ],
  // Every save checks these rules, so what checks them is not claimed here.
  'locks.spec.ts': [
    'plugins/permissions/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/element-limits.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/page-controls.tsx',
  ],
  'update-notice.spec.ts': [
    'plugins/core/src/react.tsx',
    'plugins/studio/**',
    'plugins/studio-updates/**',
    'plugins/updates/**',
    'apps/studio/src/lib/plugins.ts',
    'apps/studio/src/lib/version.ts',
    'apps/studio/src/routes/_studio/-components/plugins/**',
    'apps/studio/src/routes/api/version.ts',
  ],
  'agents.spec.ts': [
    'packages/backend/src/agents/**',
    'packages/backend/src/services/agents.ts',
    'packages/backend/src/services/drafts.ts',
    'packages/backend/src/services/app-drafts.ts',
    'packages/backend/src/services/draft-actions.ts',
    'packages/backend/src/services/plugin-input.ts',
    'packages/backend/src/services/plugin-offers.ts',
    'packages/backend/src/services/draft-records.ts',
    'packages/backend/src/services/activity*.ts',
    'apps/studio/src/routes/mcp.ts',
    // The folder is `[.]well-known`, and brackets mean something in a pattern.
    'apps/studio/src/routes/*well-known/**',
    'apps/studio/src/routes/_auth/connect-agent.tsx',
    'apps/studio/src/routes/_auth/unknown-agent.tsx',
    'apps/studio/src/routes/_auth/-components/agent-request.tsx',
    'apps/studio/src/routes/_studio/-components/agent-setup.tsx',
    'apps/studio/src/routes/_studio/-settings/agents.tsx',
    'apps/studio/src/plugins/activity-screen/**',
    'apps/studio/src/routes/_studio/projects/$projectId/drafts/**',
    'apps/studio/src/routes/_studio/projects/$projectId/-panes/drafts.tsx',
    'apps/studio/src/routes/_studio/projects/-components/drafts/**',
    'apps/studio/src/routes/_studio/projects/-utils/app-drafts.ts',
    'apps/studio/src/routes/_studio/projects/-components/theme/import/agent-source.tsx',
    'apps/studio/src/routes/_studio/projects/-components/theme/import/proposal.tsx',
  ],
  'collection-lists.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/collections/**',
  ],
  'page-images.spec.ts': [
    ...contentDrop,
    'apps/studio/src/plugins/assets-screen/**',
    'apps/studio/src/routes/_studio/projects/-components/assets/uses.tsx',
    'packages/backend/src/services/asset-uses.ts',
  ],
  'text-links.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/link-selection.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/link-token.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/text-pieces.tsx',
  ],
  'components.spec.ts': componentPropEditor,
  'plugin-elements.spec.ts': [
    'plugins/conditions/**',
    'plugins/elements/**',
    'plugins/link-preview/**',
    'plugins/ui/link-card/**',
    'plugins/ui/page/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/plugin-element.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/element-value.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/value-dock.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/plugin-element-inspector.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/plugin-element-picker.tsx',
    'apps/studio/src/routes/_studio/projects/-hooks/page-elements.ts',
    'apps/studio/src/routes/_studio/projects/-hooks/value-sources.ts',
  ],
  'plugins.spec.ts': [
    'plugins/icons/**',
    'apps/studio/src/routes/_studio/projects/$projectId/plugins/**',
    'apps/studio/src/routes/_studio/projects/-utils/plugin-installs.ts',
    'apps/studio/src/routes/_studio/-hooks/plugin-installs.ts',
  ],
  'published-data.spec.ts': [
    ...componentPropEditor,
    'apps/studio/src/routes/_studio/projects/-components/editor/components/copy-props-editor.tsx',
  ],
  'publishing.spec.ts': [
    'plugins/seo/**',
    'plugins/ui/settings/**',
    'apps/studio/src/routes/_studio/projects/$projectId/-panes/site-screens.tsx',
    'apps/studio/src/routes/_studio/projects/$projectId/apps/$partId/site/**',
    'apps/studio/src/routes/_studio/projects/-components/publish/change-address.tsx',
    'apps/studio/src/routes/_studio/projects/-components/publish/site-details.tsx',
    'apps/studio/src/routes/_studio/projects/-components/publish/site-screen.tsx',
    'packages/backend/src/services/site-heads.ts',
  ],
  // Only agents take screenshots, so no other spec comes near these.
  'screenshots.spec.ts': [
    'packages/backend/src/screenshots/**',
    'packages/backend/src/services/screenshots.ts',
  ],
  'notifications.spec.ts': [
    ...notices,
    'apps/studio/src/plugins/notification-list/**',
    'plugins/ui/button/**',
    'plugins/ui/popover/**',
  ],
  'recovery.spec.ts': [
    ...notices,
    'apps/studio/src/lib/plugins-off.ts',
    'apps/studio/src/plugins/branding/**',
    'apps/studio/src/routes/recovery.tsx',
    'apps/studio/src/routes/-components/plugin-problem.tsx',
    'apps/studio/src/routes/-components/recovery.tsx',
    'apps/studio/src/routes/_studio/-components/shell/plain-layout.tsx',
  ],
  'mcp-server.spec.ts': [
    'apps/studio/src/plugins/notification-list/call-card.tsx',
    'plugins/mcp-server/**',
    'packages/backend/src/private/operations/agent-tools.ts',
    'packages/backend/src/services/agent-tools.ts',
    'packages/backend/src/services/held-commits.ts',
  ],
  'sidebar.spec.ts': [
    'plugins/sidebar/src/entries.tsx',
    'plugins/sidebar/src/kept.ts',
  ],
  'sticky.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/sticky-room.ts',
    'apps/studio/src/routes/_studio/projects/-components/editor/sticky-rows.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/section-scroll.ts',
  ],
  'theme.spec.ts': [
    'plugins/fonts/**',
    'plugins/ui/settings/**',
    'apps/studio/src/routes/_studio/projects/-components/theme/plugin-sections.tsx',
    'apps/studio/src/routes/_studio/projects/-components/theme/sortable-row.tsx',
  ],
  'feedback.spec.ts': ['apps/studio/src/routes/_studio/-feedback/annotation-*'],
  'variables.spec.ts': contentDrop,
  // Opens Studio's sign-in from the website and follows its link back.
  'website.spec.ts': ['apps/studio/src/routes/_auth/login.tsx'],
};
