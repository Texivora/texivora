# @texivora/backend

## 0.8.0

### Minor Changes

- 338dd87: Page documents move to version 3, adding layer names, group flags, whitelisted appearance and typography, content-sized roots and one page or URL click action per element. Older documents convert on read without rewriting stored history. Add a revision-checked `page.delete` operation that soft-deletes a page with audit and refuses to delete the last page; page action targets must be live pages in the same project. Migration `0008` adds the nullable `deleted_at` column.

### Patch Changes

- 75bd312: Saving a page whose action links to a deleted page now fails with an `invalid_page_link` error that asks the owner to change or remove the link, instead of reporting lost access or a changed revision.
- Updated dependencies [338dd87]
- Updated dependencies [75bd312]
  - @texivora/kernel@0.6.0
  - @texivora/database@0.7.0

## 0.7.0

### Minor Changes

- 4d1b86c: Add owner-scoped draft pages with a starter Home page, validated container/text/button documents, immutable save revisions and atomic audit. Application and Static site projects open a page canvas with an inspector, page creation and renaming, structural editing and preview. Preserve drafts through settings overlays, reject stale and cross-project saves, and retain stored pages while unsupported project profiles pause editing.

### Patch Changes

- 8d93479: Reject oversized image uploads with the intended 413 response without explicitly cancelling the inbound HTTP transport. Preserve bounded reads and cancellation of oversized remote downloads.
- f964b5e: Add version 2 page geometry, rectangles and circles, free placement, React DnD movement/drop targets and pointer resize, numeric dimensions and spacing with CSS units, Page/Overview/Split view canvas modes and TanStack keyboard shortcuts. Read legacy page revisions through a validated conversion that preserves IDs, text, hierarchy and spacing; subsequent saves append version 2 snapshots without rewriting history. Replace dedicated button elements with labeled shapes. Keep draft authorization and revision checks in place.
- Updated dependencies [4d1b86c]
- Updated dependencies [f964b5e]
  - @texivora/kernel@0.5.0
  - @texivora/database@0.6.0

## 0.6.0

### Minor Changes

- ed14969: Introduce project profiles, revision-checked type changes and multistep project creation with workspace project navigation. Preserve existing application IDs, grants and plugin data through an additive migration, redirect legacy application links and disable unsupported Notes execution without deleting records. Project editors remain subsequent work.

### Patch Changes

- Updated dependencies [a703a9d]
- Updated dependencies [ed14969]
  - @texivora/kernel@0.4.0
  - @texivora/database@0.5.0

## 0.5.0

### Minor Changes

- 3a22233: Execute the bundled Notes capabilities through authenticated private operations with exact installation pins, scoped D1 storage, current read/write authorization, optimistic revisions and atomic audit records. This does not deploy or migrate production.

### Patch Changes

- Updated dependencies [3a22233]
- Updated dependencies [3a22233]
  - @texivora/notes-plugin@0.1.0
  - @texivora/database@0.4.0

## 0.4.0

### Minor Changes

- 93bda88: Add account-synced Appearance settings with visual circular, rounded-square and square application icon choices. Default to circular icons throughout Studio.

### Patch Changes

- Updated dependencies [93bda88]
  - @texivora/database@0.3.0
  - @texivora/kernel@0.3.0

## 0.3.0

### Minor Changes

- 1cff06b: Choose an application icon in one popover, or a drawer on mobile, and set the monogram's background color.

### Patch Changes

- Updated dependencies [1cff06b]
  - @texivora/database@0.2.0
  - @texivora/kernel@0.2.0

## 0.2.0

### Minor Changes

- 76f239e: Remove everything an account kept in the browser when it signs out, and reload pages opened by another account. Make feedback available to everyone signed in during local development. Check operation categories and actions when the server loads.
- ac25ef6: Add an annotation toolbar to feedback. Annotate one element or the entire page, or hold Ctrl (Command on a Mac) and click to select several elements for one note. Make Escape close an open note. Stop menus from opening while annotating. Show feedback tooltips and menus above the feedback panel.

### Patch Changes

- 45dd7c0: Group backend operations by category, define them with method chaining and refuse unregistered operation names. Refuse HEAD requests to image and icon routes, which could remove the image. Use create-error for backend errors.

## 0.1.0

### Minor Changes

- 45b6aad: Add owner-only feedback capture with screenshots and annotations, review feedback as one issue by default or split it into separate GitHub issues, and keep files private. Delete stored attachments when an issue closes through a verified GitHub webhook. Add shared keyboard hint primitives.
- 0a274b2: Establish the first tracked release of the existing applications and shared packages. Each project has its own version and changelog; future releases bump only the projects affected by their changesets.

### Patch Changes

- Updated dependencies [0a274b2]
  - @texivora/database@0.1.0
  - @texivora/kernel@0.1.0
