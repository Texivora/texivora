# @texivora/kernel

## 0.4.0

### Minor Changes

- ed14969: Introduce project profiles, revision-checked type changes and multistep project creation with workspace project navigation. Preserve existing application IDs, grants and plugin data through an additive migration, redirect legacy application links and disable unsupported Notes execution without deleting records. Project editors remain subsequent work.

### Patch Changes

- a703a9d: Add a workspace-selection step, inline workspace creation and a workspace dropdown to project creation while preserving project drafts and the current page.
  
  Replace default validation messages for workspace/project names, descriptions and application URLs with actionable text.

## 0.3.0

### Minor Changes

- 93bda88: Add account-synced Appearance settings with visual circular, rounded-square and square application icon choices. Default to circular icons throughout Studio.

## 0.2.0

### Minor Changes

- 1cff06b: Choose an application icon in one popover, or a drawer on mobile, and set the monogram's background color.

## 0.1.0

### Minor Changes

- 0a274b2: Establish the first tracked release of the existing applications and shared packages. Each project has its own version and changelog; future releases bump only the projects affected by their changesets.
