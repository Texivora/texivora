# @texivora/studio

## 0.7.0

### Minor Changes

- c50768f: Make the page editor usable for building a basic landing page. Add a Layers hierarchy with renaming, reordering and a context menu, grouping, Ctrl/Cmd-click and Shift-drag marquee selection, snapping and spacing guides, and inspector controls for appearance, typography, page sizing and page or link click actions. Overview pages can be moved by their background, panned with the middle mouse button, drawn on directly, and added or deleted from a context menu without losing drafts. Split panes choose any page, including the same page, and can be closed. Fix shape placement at the drop position, make view switches icon-only and animate the inspector.

### Patch Changes

- 6e8c8da: Group and reorder layers using the edited page's canvas in Overview and Split view, keep new groups inside the card that holds the selection, let a click in preview follow the deepest element with an action, and scroll `#name` section links to the layer with that name.
- 3a1b04b: Make Studio search an input-style button with its keyboard shortcut, keep the page title for screen readers only, and animate the project sidebar open and closed.
- Updated dependencies [338dd87]
- Updated dependencies [75bd312]
  - @texivora/kernel@0.6.0
  - @texivora/backend@0.8.0

## 0.6.0

### Minor Changes

- 4d1b86c: Add owner-scoped draft pages with a starter Home page, validated container/text/button documents, immutable save revisions and atomic audit. Application and Static site projects open a page canvas with an inspector, page creation and renaming, structural editing and preview. Preserve drafts through settings overlays, reject stale and cross-project saves, and retain stored pages while unsupported project profiles pause editing.
- 0375638: Add global Studio tabs with an authorized command picker and in-memory draft retention, a hidden-by-default canvas project sidebar with pin/hover navigation, cursor-centered modifier-wheel zoom, automatic page fit, and independent split panes with page preview cards. Add Shift multi-selection, group drag and context actions, and native TanStack keycap formatting. Export shared shadcn Command primitives. No page-document or database migration is required.
- 1f4f179: Use clean masked settings URLs with a single Studio overlay. Preserve the current page and unsaved drafts while switching settings sections, restore the underlying URL on close, and support direct links and older appended settings URLs.
- f964b5e: Add version 2 page geometry, rectangles and circles, free placement, React DnD movement/drop targets and pointer resize, numeric dimensions and spacing with CSS units, Page/Overview/Split view canvas modes and TanStack keyboard shortcuts. Read legacy page revisions through a validated conversion that preserves IDs, text, hierarchy and spacing; subsequent saves append version 2 snapshots without rewriting history. Replace dedicated button elements with labeled shapes. Keep draft authorization and revision checks in place.
- c29c092: Unify the Studio header with scrolling tabs, page switching and global search. Add a no-tabs start screen, middle-click and close-all, global creation commands and contextual keyboard shortcuts with a Settings reference. Fix page creation across sidebar and command entry points, preserve draggable Overview board positions, constrain canvas dragging and allow direct resumption of paused page workspaces. No data migration is required.

### Patch Changes

- 2e9d67b: Unify the editor header, move element tools into a floating bottom toolbar, and replace inspector dropdowns with compact visual choices. Add a floating quick-inspector rail and properties card when the sidebar is collapsed, with URL-owned presentation state and shared draft editing. Move project settings and sharing into an icon-labeled overflow menu while preserving the current page and selection.
- df5720d: Keep page naming and switching available on compact screens, and commit nested canvas-margin drops at the position shown by the bounded preview.
- 8d93479: Reject oversized image uploads with the intended 413 response without explicitly cancelling the inbound HTTP transport. Preserve bounded reads and cancellation of oversized remote downloads.
- 1f4f179: List workspace projects with icons and direct navigation to the existing Projects settings section. Preserve workspace return context with desktop/mobile back controls, including refresh and browser history.
- Updated dependencies [4d1b86c]
- Updated dependencies [0375638]
- Updated dependencies [8d93479]
- Updated dependencies [f964b5e]
  - @texivora/kernel@0.5.0
  - @texivora/backend@0.7.0
  - @texivora/ui@0.4.0

## 0.5.0

### Minor Changes

- ed14969: Introduce project profiles, revision-checked type changes and multistep project creation with workspace project navigation. Preserve existing application IDs, grants and plugin data through an additive migration, redirect legacy application links and disable unsupported Notes execution without deleting records. Project editors remain subsequent work.

### Patch Changes

- d62488c: Run silent version refresh from each auth form and retry the readiness check when that form hydrates, while preserving protections for entered credentials, focused fields and repeated reloads.
- 25ef2b0: Derive project creation's current workspace from route scope instead of copying it into form state. Offer workspace selection only on unscoped list pages.
- a703a9d: Add a workspace-selection step, inline workspace creation and a workspace dropdown to project creation while preserving project drafts and the current page.

  Replace default validation messages for workspace/project names, descriptions and application URLs with actionable text.
- d6b0419: Allow explicit public cross-app origins for isolated previews and browser-test builds while retaining default development and production URLs.
- ab6437a: Render the page-error retry action as a React component so failed background queries do not trigger an invalid-hook crash. Preserve navigation to sign-in after session expiration.
- a16e9cd: Open project creation over the current Studio page from every New project entry point. Keep workspace selection in the creation draft and preserve the underlying page and URL view state when closing.
- 0cabd08: Refine project creation with module-level Multi-step Form definitions and a shared form layout, header back navigation, and visual confirmation for project type changes. Organize Studio support components by responsibility and use pointer cursors for interactive controls.
- f819c7e: Keep project identity in its tools sidebar, preserve the originating page beneath settings, and include project type and sharing controls in Manage project. Scope creation drafts to the router and reset them through navigation without React effects.
- 0e99137: Make the project tools sidebar span the full desktop viewport, keep the workspace rail fixed, and consistently render compact project navigation with working tooltips. Align the project title with the workspace switcher.
- 5cf4885: Use a centered, consistent rail selection highlight for the active project, preserve icon size, and expose the current project to assistive technology. Highlight All projects only on its list views.
- ef0b784: Standardize workspace, project and Appearance settings with reusable sections, headings, bordered groups and responsive label/control rows.
- 7fb0a10: Initialize feedback controls before accepting interaction, wait for hydration before silent version refresh checks, and preserve project type confirmations in workspace settings.
- Updated dependencies [a703a9d]
- Updated dependencies [0cabd08]
- Updated dependencies [ed14969]
- Updated dependencies [f819c7e]
- Updated dependencies [ef0b784]
  - @texivora/kernel@0.4.0
  - @texivora/ui@0.3.2
  - @texivora/backend@0.6.0

## 0.4.1

### Patch Changes

- Updated dependencies [3a22233]
  - @texivora/backend@0.5.0

## 0.4.0

### Minor Changes

- 93bda88: Add account-synced Appearance settings with visual circular, rounded-square and square application icon choices. Default to circular icons throughout Studio.

### Patch Changes

- Updated dependencies [93bda88]
  - @texivora/backend@0.4.0
  - @texivora/kernel@0.3.0

## 0.3.1

### Patch Changes

- 3eddbe7: Keep the application icon panel the same height on every tab, and show progress inside the button while an icon is saved.
- Updated dependencies [3eddbe7]
  - @texivora/ui@0.3.1

## 0.3.0

### Minor Changes

- 1cff06b: Choose an application icon in one popover, or a drawer on mobile, and set the monogram's background color.

### Patch Changes

- Updated dependencies [1cff06b]
  - @texivora/ui@0.3.0
  - @texivora/backend@0.3.0
  - @texivora/kernel@0.2.0

## 0.2.1

### Patch Changes

- ea98f5e: Make feedback work while a drawer or dialog is open. Keep annotation tools off the feedback review.
- Updated dependencies [ea98f5e]
  - @texivora/ui@0.2.1

## 0.2.0

### Minor Changes

- 76f239e: Remove everything an account kept in the browser when it signs out, and reload pages opened by another account. Make feedback available to everyone signed in during local development. Check operation categories and actions when the server loads.
- ac25ef6: Add an annotation toolbar to feedback. Annotate one element or the entire page, or hold Ctrl (Command on a Mac) and click to select several elements for one note. Make Escape close an open note. Stop menus from opening while annotating. Show feedback tooltips and menus above the feedback panel.
- 664ca8a: Show a toast with a Refresh button when an open Studio tab is out of date. Refresh login and signup pages silently when their fields are empty. Add the shared shadcn Sonner toast. Clicking a toast no longer closes an open dialog or drawer.

### Patch Changes

- 45dd7c0: Group backend operations by category, define them with method chaining and refuse unregistered operation names. Refuse HEAD requests to image and icon routes, which could remove the image. Use create-error for backend errors.
- 38b88ff: Show the Texivora icon in browser tabs and on phone home screens.
- Updated dependencies [76f239e]
- Updated dependencies [45dd7c0]
- Updated dependencies [38b88ff]
- Updated dependencies [ac25ef6]
- Updated dependencies [664ca8a]
  - @texivora/backend@0.2.0
  - @texivora/ui@0.2.0

## 0.1.0

### Minor Changes

- 45b6aad: Add owner-only feedback capture with screenshots and annotations, review feedback as one issue by default or split it into separate GitHub issues, and keep files private. Delete stored attachments when an issue closes through a verified GitHub webhook. Add shared keyboard hint primitives.
- 0a274b2: Establish the first tracked release of the existing applications and shared packages. Each project has its own version and changelog; future releases bump only the projects affected by their changesets.

### Patch Changes

- Updated dependencies [45b6aad]
- Updated dependencies [0a274b2]
  - @texivora/backend@0.1.0
  - @texivora/ui@0.1.0
  - @texivora/kernel@0.1.0
