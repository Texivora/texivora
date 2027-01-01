// Which source files each browser spec covers, for choosing the specs a change
// needs (selectSpecs in scripts/affected.mjs). A changed file runs every spec
// that claims it. When no spec of the app it belongs to claims it, that app's
// basics run. Everything runs once more before a release, so a claim that is
// missing here is found then, and never reaches anyone.
//
// Claim a file for the specs whose steps would fail if it broke, not for every
// spec that happens to load it.

/** What runs for a file that no spec claims: signing in, editing, publishing. */
export const basics = {
  studio: ['editor.spec.ts', 'navigation.spec.ts', 'publishing.spec.ts'],
  website: ['website.spec.ts'],
};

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
    'packages/backend/src/services/{sharing,members,agent-access}.ts',
    'packages/kernel/src/authorization.ts',
    'apps/studio/src/routes/_studio/applications/**',
    'apps/studio/src/routes/invitations/**',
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
    'apps/studio/src/routes/_studio/projects/-components/editor/autosave*',
    'apps/studio/src/routes/_studio/projects/-components/editor/form/**',
    'packages/backend/src/services/{autosaves,saved-pages}.ts',
    'packages/kernel/src/page-changes.ts',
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
    'packages/backend/src/services/{draft-*,app-edits,agent-saves}.ts',
    'apps/studio/src/routes/_studio/-components/{agent-drafts,agent-saves}/**',
    'tests/e2e/agent.ts',
    'packages/theme-import/**',
    'apps/studio/src/routes/_studio/projects/-components/theme/import/**',
  ],
  'collection-lists.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/collections/**',
    'apps/studio/src/routes/_studio/projects/-components/collection-frame.tsx',
  ],
  'page-images.spec.ts': [
    ...contentDrop,
    'apps/studio/src/routes/_studio/projects/-components/editor/image-inspector.tsx',
    'packages/backend/src/services/assets.ts',
    'apps/studio/src/plugins/assets-screen/**',
    'apps/studio/src/routes/_studio/projects/-components/assets/uses.tsx',
    'packages/backend/src/services/asset-uses.ts',
  ],
  'text-links.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/link-selection.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/link-token.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/text-pieces.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/{text-content,token-field}.tsx',
    'packages/kernel/src/{formatted-text,page-links}.ts',
  ],
  'components.spec.ts': [
    ...componentPropEditor,
    'apps/studio/src/routes/_studio/projects/-components/editor/components/**',
    'packages/backend/src/services/{components,saved-components}.ts',
    'packages/kernel/src/components.ts',
  ],
  'plugin-elements.spec.ts': [
    'plugins/conditions/**',
    'plugins/elements/**',
    'plugins/link-preview/**',
    'plugins/ui/link-card/**',
    'plugins/ui/page/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/plugin-element.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/element-value.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/source-group.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/plugin-values.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/placed-value.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/value-dock.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/plugin-element-inspector.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/plugin-element-picker.tsx',
    'apps/studio/src/routes/_studio/projects/-hooks/page-elements.ts',
    'apps/studio/src/routes/_studio/projects/-hooks/value-sources.ts',
    'apps/studio/src/routes/_studio/projects/-components/editor/links/**',
    'packages/backend/src/services/{page-elements,plugin-questions}.ts',
    'packages/kernel/src/plugin-elements.ts',
  ],
  'plugins.spec.ts': [
    'plugins/icons/**',
    'apps/studio/src/routes/_studio/projects/$projectId/plugins/**',
    'apps/studio/src/routes/_studio/projects/-utils/plugin-installs.ts',
    'apps/studio/src/routes/_studio/projects/-utils/plugins.ts',
    'apps/studio/src/routes/_studio/-hooks/plugin-installs.ts',
    'packages/backend/src/services/{icon-packs,icons,open-packs,plugins,workspace-plugins}.ts',
    'apps/studio/src/routes/_studio/projects/-components/icons/**',
  ],
  'published-data.spec.ts': [
    ...componentPropEditor,
    'apps/studio/src/routes/_studio/projects/-components/editor/components/copy-props-editor.tsx',
    'apps/sites/**',
    'packages/page-renderer/**',
    'packages/backend/src/services/{site-data,site-pages,published-queries}.ts',
    'packages/kernel/src/{data-pages,linked-nodes,request-pages}.ts',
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
    'apps/sites/**',
    'packages/page-renderer/**',
    'apps/studio/src/routes/_studio/projects/-components/{publish,domains,redirects}/**',
    'apps/studio/src/routes/_studio/projects/-components/release*',
    'packages/backend/src/services/{sites,site-*,domain*,hostnames,redirects}.ts',
    'packages/kernel/src/{sites,domains,redirects}.ts',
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
    'plugins/ui/sidebar/**',
  ],
  'sticky.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/sticky-room.ts',
    'apps/studio/src/routes/_studio/projects/-components/editor/sticky-rows.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/section-scroll.ts',
    'packages/page-renderer/**',
  ],
  'theme.spec.ts': [
    'plugins/fonts/**',
    'plugins/ui/settings/**',
    'apps/studio/src/routes/_studio/projects/-components/theme/plugin-sections.tsx',
    'apps/studio/src/routes/_studio/projects/-components/theme/sortable-row.tsx',
    'apps/studio/src/plugins/theme-screen/**',
    'plugins/theme/**',
    'apps/studio/src/routes/_studio/projects/-components/theme/**',
    'apps/studio/src/routes/_studio/projects/-components/fonts.tsx',
    'packages/backend/src/services/{themes,fonts}.ts',
    'packages/kernel/src/{theme,tokens,fonts}.ts',
    'apps/studio/src/routes/api/projects/$projectId/fonts/**',
  ],
  'feedback.spec.ts': [
    'apps/studio/src/routes/_studio/-feedback/annotation-*',
    'apps/studio/src/routes/_studio/-feedback/**',
    'packages/backend/src/feedback/**',
  ],
  'variables.spec.ts': [
    ...contentDrop,
    'apps/studio/src/routes/_studio/projects/-components/editor/{variables,links}/**',
    'packages/backend/src/services/variables.ts',
    'packages/kernel/src/{variables,value-format}.ts',
  ],
  'assets.spec.ts': [
    'apps/studio/src/plugins/assets-screen/**',
    'apps/studio/src/routes/_studio/projects/-components/assets/**',
    'packages/backend/src/services/assets.ts',
    'apps/studio/src/routes/api/projects/$projectId/assets/**',
  ],
  'auth-security.spec.ts': [
    'packages/backend/src/{auth,email}/**',
    'apps/studio/src/routes/_auth/**',
    'apps/studio/src/routes/api/auth/**',
  ],
  'auto-layout.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/layout-inspector.tsx',
  ],
  'canvas-tools.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/{toolbar,tool-button,action-bar}.tsx',
    'apps/studio/src/plugins/canvas-tools/**',
  ],
  'data.spec.ts': [
    'plugins/collections/**',
    'apps/studio/src/plugins/data-screen/**',
    'apps/studio/src/routes/_studio/projects/$projectId/data/**',
    'packages/backend/src/services/{collections,field-conversions}.ts',
    'packages/kernel/src/{collections,field-changes}.ts',
  ],
  'editor.spec.ts': [
    'plugins/editor/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/*.{ts,tsx}',
    'apps/studio/src/routes/_studio/projects/-components/editor/{canvas,form}/**',
    'packages/backend/src/services/{pages,page-settings,page-order,saved-pages}.ts',
    'packages/kernel/src/{pages,page-*,node-actions}.ts',
  ],
  'images.spec.ts': [
    'packages/backend/src/media/**',
    'packages/backend/src/services/{stored-images,storage}.ts',
    'apps/studio/src/routes/api/{applications,workspaces}/**',
  ],
  'landing-builder.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/form/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/{page-switcher,overview}.tsx',
  ],
  'navigation.spec.ts': [
    'apps/studio/src/routes/_studio/-components/{navigation,pages,shell}/**',
    'apps/studio/src/plugins/{project-screens,projects,recent,studio-layout}/**',
  ],
  'queries.spec.ts': [
    'packages/queries/**',
    'apps/studio/src/routes/_studio/projects/-components/query/**',
    'packages/backend/src/services/{queries,published-queries,sample-*,adaptive-samples}.ts',
  ],
  'size-classes.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/{size,shape-bar,override-marker}.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/**',
    'packages/kernel/src/{size-classes,adapt}.ts',
    'packages/page-renderer/**',
  ],
  'studio-qol.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/form/**',
  ],
  'workspace-editor.spec.ts': [
    'plugins/{tabs,tab-link}/**',
    'apps/studio/src/routes/_studio/-components/tabs/**',
    'apps/studio/src/routes/_studio/projects/-components/split/**',
  ],
  'workspaces.spec.ts': [
    'plugins/workspace/**',
    'apps/studio/src/plugins/workspaces/**',
    'apps/studio/src/routes/_studio/workspaces/**',
    'packages/backend/src/services/{workspaces,projects}.ts',
    'apps/studio/src/routes/_studio/-components/projects/**',
  ],
  // Opens Studio's sign-in from the website and follows its link back.
  'website.spec.ts': ['apps/studio/src/routes/_auth/login.tsx'],
};
