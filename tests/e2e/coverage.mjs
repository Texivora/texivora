// Which source files each browser spec covers, for choosing the specs a change
// needs (selectSpecs in scripts/affected.mjs). A changed file runs every spec
// that claims it. When no spec of the app it belongs to claims it, that app's
// whole suite runs, so a missing entry costs time, never coverage.
//
// Claim a file only for every spec that exercises it. A claim from a spec of
// the file's own app replaces that app's whole suite, so a claim that misses a
// spec skips it. A claim from another app's spec only adds that spec.
const canvasContentDrop =
  'apps/studio/src/routes/_studio/projects/-components/editor/canvas/content-drop.ts';
const componentPropEditor = [
  'apps/studio/src/routes/_studio/projects/-components/editor/components/props-editor.tsx',
  'apps/studio/src/routes/_studio/projects/-components/editor/components/prop-details.tsx',
  'apps/studio/src/routes/_studio/projects/-components/editor/components/prop-drag.tsx',
  'apps/studio/src/routes/_studio/projects/-components/editor/components/prop-placement.ts',
];

export const coverage = {
  'agents.spec.ts': [
    'packages/backend/src/agents/**',
    'packages/backend/src/services/agents.ts',
    'packages/backend/src/services/drafts.ts',
    'apps/studio/src/routes/mcp.ts',
    // The folder is `[.]well-known`, and brackets mean something in a pattern.
    'apps/studio/src/routes/*well-known/**',
    'apps/studio/src/routes/_auth/connect-agent.tsx',
    'apps/studio/src/routes/_auth/-components/agent-request.tsx',
    'apps/studio/src/routes/_studio/-components/agent-setup.tsx',
    'apps/studio/src/routes/_studio/-settings/agents.tsx',
    'apps/studio/src/routes/_studio/projects/-components/theme/import/agent-source.tsx',
    'apps/studio/src/routes/_studio/projects/-components/theme/import/proposal.tsx',
  ],
  'collection-lists.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/collections/**',
    canvasContentDrop,
  ],
  'domains.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/domains/**',
    'apps/studio/src/routes/_studio/projects/-utils/domains.ts',
    'packages/backend/src/services/domains.ts',
  ],
  'item-pages.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/item-page.tsx',
    'apps/studio/src/routes/_studio/projects/-hooks/collection-samples.ts',
    'apps/studio/src/routes/_studio/projects/-utils/item-pages.ts',
  ],
  'page-images.spec.ts': [canvasContentDrop],
  'page-icons.spec.ts': [
    'packages/icons/**',
    'packages/backend/src/services/icons.ts',
    'packages/backend/src/services/plugins.ts',
    'apps/studio/src/routes/_studio/projects/-components/icons/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/icon-inspector.tsx',
    'apps/studio/src/routes/_studio/projects/$projectId/plugins/**',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/icon.tsx',
    'apps/studio/src/routes/_studio/projects/-hooks/icon-drawing.ts',
    'apps/studio/src/routes/_studio/projects/-utils/icons.ts',
    'apps/studio/src/routes/_studio/projects/-utils/icon-names.ts',
  ],
  'hover-designs.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/hover-border.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/hover-rules.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/hover-design.ts',
    'packages/page-renderer/src/hover.ts',
  ],
  'text-links.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/link-selection.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/link-token.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/text-pieces.tsx',
  ],
  'components.spec.ts': componentPropEditor,
  'plugins.spec.ts': [
    'plugins/lucide/**',
    'plugins/simple-icons/**',
    'packages/icons/**',
    'packages/backend/src/plugins/**',
    'apps/studio/plugin-files.ts',
    'apps/studio/src/routes/_studio/projects/$projectId/plugins/**',
    'apps/studio/src/routes/_studio/-hooks/plugin-installs.ts',
  ],
  'published-data.spec.ts': [
    ...componentPropEditor,
    'apps/studio/src/routes/_studio/projects/-components/editor/components/copy-props-editor.tsx',
  ],
  // Only agents take screenshots, so no other spec comes near these.
  'screenshots.spec.ts': [
    'packages/backend/src/screenshots/**',
    'packages/backend/src/services/screenshots.ts',
  ],
  'sticky.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/editor/sticky-room.ts',
    'apps/studio/src/routes/_studio/projects/-components/editor/sticky-rows.tsx',
    'apps/studio/src/routes/_studio/projects/-components/editor/canvas/section-scroll.ts',
  ],
  'theme-import.spec.ts': [
    'packages/theme-import/**',
    'packages/backend/src/website/**',
    'apps/studio/src/routes/_studio/projects/-components/theme/import/**',
    'apps/studio/src/routes/_studio/projects/-components/theme/export-button.tsx',
  ],
  'theme.spec.ts': [
    'apps/studio/src/routes/_studio/projects/-components/theme/sortable-row.tsx',
  ],
  'variables.spec.ts': componentPropEditor,
  'feedback.spec.ts': ['apps/studio/src/routes/_studio/-feedback/annotation-*'],
  // Opens Studio's sign-in from the website and follows its link back.
  'website.spec.ts': ['apps/studio/src/routes/_auth/login.tsx'],
};
