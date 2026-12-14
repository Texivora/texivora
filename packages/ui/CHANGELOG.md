# @texivora/ui

## 0.7.0

### Minor Changes

- 340ec3b: Add Resizable panel group, panel and handle components, and `useResizableLayout` to keep their sizes.
- e471f96: When a newer Studio is deployed, a download icon appears in the side rail instead of a toast that never closes. Hovering or focusing it shows the new version and what changed since the running one, and clicking it refreshes, asking first when pages have unsaved changes. `/api/version` lists those changes when given the running version as `since`. **Back to website** moves from the foot of the side rail into the account menu. `@texivora/ui` adds a `HoverCard` component.

## 0.6.0

### Minor Changes

- 0b5f6d8: Studio's presentational components are now composed at their call sites from small primitives that take children and native props, instead of templates configured by custom props. `ColorInput` in `@texivora/ui` is now a family of parts (`ColorInput`, `ColorInputTrigger`, `ColorInputSwatch`, `ColorInputValue`, `ColorInputContent` and `ColorInputTitle`), and a `SegmentedControl` (a radio group drawn as joined buttons) is added. Text alignment in the inspector uses it, so the arrow keys select an alignment. Nothing else changes for people using Studio.

## 0.5.0

### Minor Changes

- e33c1e6: Publish sites automatically on save. The first save of a never-published project opens the publish dialog with auto publish on, the Publish button shows an icon with a tooltip while auto publish is on, publishing outcomes appear as short toasts, and Mod+Alt+P opens publishing.
- a4dd7e3: Rotate elements from the inspector or by dragging the handle above them, with Shift for 15 degree steps.

  Every color control uses a full color picker with opacity, which opens beside the inspector. Borders can be removed, and `Mod+A` selects everything on the page.

  Combined shapes with an action link from their outline on published pages.

  The live release is marked with a green dot, the project type moves into the project actions menu, Save is an icon button, and the floating inspector stays below the header.

## 0.4.0

### Minor Changes

- 0375638: Add global Studio tabs with an authorized command picker and in-memory draft retention, a hidden-by-default canvas project sidebar with pin/hover navigation, cursor-centered modifier-wheel zoom, automatic page fit, and independent split panes with page preview cards. Add Shift multi-selection, group drag and context actions, and native TanStack keycap formatting. Export shared shadcn Command primitives. No page-document or database migration is required.

## 0.3.2

### Patch Changes

- 0cabd08: Refine project creation with module-level Multi-step Form definitions and a shared form layout, header back navigation, and visual confirmation for project type changes. Organize Studio support components by responsibility and use pointer cursors for interactive controls.
- f819c7e: Keep project identity in its tools sidebar, preserve the originating page beneath settings, and include project type and sharing controls in Manage project. Scope creation drafts to the router and reset them through navigation without React effects.
- ef0b784: Standardize workspace, project and Appearance settings with reusable sections, headings, bordered groups and responsive label/control rows.

## 0.3.1

### Patch Changes

- 3eddbe7: Keep the application icon panel the same height on every tab, and show progress inside the button while an icon is saved.

## 0.3.0

### Minor Changes

- 1cff06b: Choose an application icon in one popover, or a drawer on mobile, and set the monogram's background color.

## 0.2.1

### Patch Changes

- ea98f5e: Make feedback work while a drawer or dialog is open. Keep annotation tools off the feedback review.

## 0.2.0

### Minor Changes

- 664ca8a: Show a toast with a Refresh button when an open Studio tab is out of date. Refresh login and signup pages silently when their fields are empty. Add the shared shadcn Sonner toast. Clicking a toast no longer closes an open dialog or drawer.

### Patch Changes

- 38b88ff: Show the Texivora icon in browser tabs and on phone home screens.

## 0.1.0

### Minor Changes

- 45b6aad: Add owner-only feedback capture with screenshots and annotations, review feedback as one issue by default or split it into separate GitHub issues, and keep files private. Delete stored attachments when an issue closes through a verified GitHub webhook. Add shared keyboard hint primitives.
- 0a274b2: Establish the first tracked release of the existing applications and shared packages. Each project has its own version and changelog; future releases bump only the projects affected by their changesets.
