# @texivora/database

## 0.7.0

### Minor Changes

- 338dd87: Page documents move to version 3, adding layer names, group flags, whitelisted appearance and typography, content-sized roots and one page or URL click action per element. Older documents convert on read without rewriting stored history. Add a revision-checked `page.delete` operation that soft-deletes a page with audit and refuses to delete the last page; page action targets must be live pages in the same project. Migration `0008` adds the nullable `deleted_at` column.

## 0.6.0

### Minor Changes

- 4d1b86c: Add owner-scoped draft pages with a starter Home page, validated container/text/button documents, immutable save revisions and atomic audit. Application and Static site projects open a page canvas with an inspector, page creation and renaming, structural editing and preview. Preserve drafts through settings overlays, reject stale and cross-project saves, and retain stored pages while unsupported project profiles pause editing.

## 0.5.0

### Minor Changes

- ed14969: Introduce project profiles, revision-checked type changes and multistep project creation with workspace project navigation. Preserve existing application IDs, grants and plugin data through an additive migration, redirect legacy application links and disable unsupported Notes execution without deleting records. Project editors remain subsequent work.

## 0.4.0

### Minor Changes

- 3a22233: Add application-scoped plugin installation records and Notes storage with pinned release metadata, permission flags, revisions and composite scope constraints. Migration 0005 is additive and has not been applied to production.

## 0.3.0

### Minor Changes

- 93bda88: Add account-synced Appearance settings with visual circular, rounded-square and square application icon choices. Default to circular icons throughout Studio.

## 0.2.0

### Minor Changes

- 1cff06b: Choose an application icon in one popover, or a drawer on mobile, and set the monogram's background color.

## 0.1.0

### Minor Changes

- 0a274b2: Establish the first tracked release of the existing applications and shared packages. Each project has its own version and changelog; future releases bump only the projects affected by their changesets.
