# @texivora/ui

## 0.13.0

### Minor Changes

- 20658d9: Domains, Redirects, SEO and Releases open inside Publish, and each can open in a new tab

## 0.12.4

### Patch Changes

- 8aa33c8: Settings, SEO, fonts, roles and the right sidebar of the editor now show what you can change in the same way. A page also says whether its search title, description and share image are its own, with a button to inherit the site's

## 0.12.3

### Patch Changes

- 0821397: Sites only get the files of fonts that their own pages use, and publish again
  when one of those gets other files. Fonts from the catalog come with all of
  their languages, or can't be added. Page settings show the address that a page
  is really published at.

## 0.12.2

### Patch Changes

- bb1b170: The settings show which version of Studio is running, with a button that checks for a newer one.

## 0.12.1

### Patch Changes

- 89dfb62: See everything an agent's app adds before you accept it. A deletion that shows up while you review starts unchecked, and redirects can no longer lead visitors in circles until you publish.

## 0.12.0

### Minor Changes

- 2114d34: Find icons in one list across all your packs. More of them load as you scroll, you can choose which packs to look in, and a button clears the search.

## 0.11.0

### Minor Changes

- 7dca84f: Notices, statuses and labels have colors that say what they mean: green for done, blue for news, amber for a warning and red for an error.

## 0.10.0

### Minor Changes

- 11b13b7: Add your own domains to a site from the Publish dialog, with the DNS records to copy and how far each domain is.

## 0.9.0

### Minor Changes

- d47c970: Open a plugin to see it in full beside the list, and search, filter and sort plugins. Installing goes on in the background with its progress on the plugin, and in the notifications once you leave the Plugins screen.

## 0.8.7

### Patch Changes

- 38ae214: The browser icon of a local copy has a **LOCAL** ribbon, so its tabs stand out from production.

## 0.8.6

### Patch Changes

- a32c996: **Import** in the theme editor opens one dialog with two steps: drop a file or enter a website address, then choose what replaces each part of your theme. Colors, spacing, radii and text styles are reordered by dragging them, with the arrow keys on their handle or from its menu, instead of with arrow buttons.

  In a dialog with dropdowns or switches, only the content scrolls, so its title and buttons stay in view.

## 0.8.5

### Patch Changes

- bbda2d8: Show when an item was created or updated in the date format you choose, on the canvas and on published pages. Pick an item's dates and date filters from the same calendar the table uses, with menus for the month and year.

## 0.8.4

### Patch Changes

- 7378114: A page can be published once for each item of a collection, at its own address, and a list's items link to their pages. Menus open above the Feedback button.

## 0.8.3

### Patch Changes

- 7772493: Preview shows a page as its published site does, filling the window at its real size and showing up to 100 rows of a list. Select lists open above the Feedback button. A component prop mapped to an image field now shows the image, in that copy only. Undo and redo follow the order edits were made, on the page and in components edited through a copy. A reload keeps those component edits, and any page draft beside them. Publishing waits for list settings that are still saving. A grid can become a row on tablets and phones. The Data screen starts with development data.

## 0.8.2

### Patch Changes

- 7d6efe9: Persist AI sample jobs and notification progress on the server, execute batches with Cloudflare Workflows and retry pending dispatches from a scheduled outbox. Close the dialog immediately, show a toast and expose durable progress from the global notification bell. Refresh the active development collection as rows arrive; accepted jobs survive navigation, reloads and closing Studio. Add migration 0030 and Workflow bindings for Studio environments.

  Organize project navigation as independently collapsible app, Backend and Resources explorer groups, with search, Pages, Components, collections and a pinned Add to project action. Preserve collapse choices per project.

## 0.8.1

### Patch Changes

- 40ba0ab: Move Query into a shadcn sidebar footer with open and close indicators, keep dock height in local state, and expand selected graph nodes into animated inline editors. Center table empty and error states in the available content area.

  Keep dock actions in the query header and node actions together, align the sidebar and table footers, and place Result below suggested steps. Use a single Data environment switch and add Ctrl/Cmd+J to toggle the query panel, including from the SQL editor. Animate panel layouts and graph bounds toward stable targets with reduced-motion support.

  Choose 1–100 sample items in a dialog. A labeled Live/Development switch controls collection browsing and read-only Data query previews together; page canvases continue using development data. Preview caches retain successful rows only within the same project, backend and environment. Existing query-preview callers default to development data, with unchanged authorization and project isolation. No migration is required.

  Show sample-generation failures inside the dialog while preserving the entered count for retry. Bind the requested slugs as one JSON value so larger batches, including 35 and 100 items, stay within the database parameter limit while retaining atomic authorization, capacity, field-revision and address checks.

  Start visual queries with a single collection node. Contextual plus controls open circular icon choosers to their right with hover/focus tooltips, clockwise reveals and reverse closing. Query nodes poof in and out using the existing Motion dependency. Automatic overview fitting stays at or below 100% while manual zoom remains available, and join node identities remain stable when earlier joins are removed. These graph interactions add no document or database migration.

## 0.8.0

### Minor Changes

- 0105edf: Manage a project's collections in Studio. The new Data screen lists the Backend's collections and shows a collection's items in a table that the server searches, sorts and pages, with the search, sort and page in the URL. Select and delete items together, drag and hide columns, edit text, numbers and dates in place, and open an item in a form docked beside the table. Each collection has its own address under Data. Start a collection from a preset, rename, open or delete it from its context menu, and edit its fields. Collections now need at least one field. Editors choose the pages an item links to through the new `pages.targets` operation, which lists only page names and apps. The UI package adds Checkbox, Calendar, Table and PopoverAnchor.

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
