# @texivora/backend

## 0.13.0

### Minor Changes

- 35a9fbc: A new app can start as a copy of an existing app, keeping how every page looks on each screen size.
- e643640: Pages can show images from the project's library. Place them with the new Image tool, drop image files on the canvas, or drag them from the library onto a page. Published sites carry their own copies.
- f376552: Each project has an image library: owners upload PNG, JPEG, WebP and GIF images up to 10 MB from the new Assets page, and everyone who can open the project sees them.

### Patch Changes

- e864409: The asset library shows images while they upload, previews an image when you click it, has a right-click menu to preview, download or delete, and asks to confirm a delete on the card instead of in a dialog. Images used on pages show a link badge that lists those pages on hover, and the preview lists them too. The preview has its own address (`?preview=` and the image's ID), says so when that image is not in the library, opens as a drawer on small screens, steps between images with the arrow keys or its buttons, and offers Download and Delete. Uploads and deletes only show a toast when they fail. The Assets page opens in a tab of its own, named Assets.
- 1bc3297: Studio has an **Open links in** setting: Current tab or New tab. You choose a default in Appearance, and a workspace or project can choose its own for everyone. Ctrl, Cmd and middle clicks always open a new tab.
- 19b9c6e: Image alt text keeps the spaces you type, image resize handles stay reachable, new images fit inside a padded container, and release previews show the release's own image copies. Asset usages link only to editors you can open, and focus returns to the asset after a preview closes. A command picker action and a reload select the tab that already shows the resource, Search Studio follows the **Open links in** setting, and shared projects follow their workspace's choice.
- Updated dependencies [e387e51]
- Updated dependencies [35a9fbc]
- Updated dependencies [1bc3297]
- Updated dependencies [e643640]
- Updated dependencies [dc30696]
- Updated dependencies [f376552]
  - @texivora/kernel@0.14.0
  - @texivora/page-renderer@0.5.0
  - @texivora/database@0.12.0

## 0.12.2

### Patch Changes

- Updated dependencies [8cfbe64]
  - @texivora/kernel@0.13.0
  - @texivora/page-renderer@0.4.0

## 0.12.1

### Patch Changes

- 6af226d: Published pages adapt to size classes. Elements that differ by size class get one rule per class inside a media query for that class's widths, hidden elements take no space, and a page that adapts uses the device's width on phones. Pages without overrides render as before. The renderer version is now 8.
- Updated dependencies [7a13951]
- Updated dependencies [6af226d]
  - @texivora/kernel@0.12.0
  - @texivora/page-renderer@0.3.0

## 0.12.0

### Minor Changes

- e81ef0c: Projects now store their theme. Migration `0017` gives every project the starter theme and keeps each saved theme as a revision. Owners save the theme against the revision they loaded; a save cannot delete a token a saved page still uses. Publishing renders the site with the saved theme, refuses pages that use a token the theme no longer has, and records the theme revision in the release, so the publish dialog shows a newer saved theme as a change. Saving the theme republishes sites that publish automatically.

### Patch Changes

- 635a565: Pages can now refer to project theme tokens. The kernel defines the project theme (colors with light and dark values, spacing, radii and text styles), the starter theme every project will start with, and a randomizer that rerolls the starter tokens into a new palette, roundness and font pairing while keeping text readable. Page documents move to version 5, which adds token references and letter spacing; version 4 pages read unchanged. The page renderer publishes theme colors as CSS custom properties in `_site/theme.css`, with light, dark or the visitor's color scheme, and resolves the other tokens when rendering. Releases record document version 5.
- Updated dependencies [5500653]
- Updated dependencies [e81ef0c]
- Updated dependencies [635a565]
  - @texivora/kernel@0.11.0
  - @texivora/page-renderer@0.2.0
  - @texivora/database@0.11.0

## 0.11.1

### Patch Changes

- Updated dependencies [0436203]
  - @texivora/database@0.10.0
  - @texivora/kernel@0.10.0
  - @texivora/page-renderer@0.1.3

## 0.11.0

### Minor Changes

- 7ddce63: Replace project types with starting points. Creation asks for a starting point (Website, Web app with backend, Mobile app, Backend only or Blank), project types can no longer be changed, and new `part.add`, `part.archive`, `part.restore` and `part.rename` operations change a project's parts. Publishing and releases act on the Web app: the releases page moves to `/projects/$projectId/apps/$partId/releases` and release downloads to `/api/projects/$projectId/apps/$partId/releases/$releaseId/export`.

### Patch Changes

- Updated dependencies [7ddce63]
  - @texivora/kernel@0.9.0
  - @texivora/page-renderer@0.1.2

## 0.10.0

### Minor Changes

- 6a2dfca: Add project parts and targets. Pages belong to an app part, releases and the site address to its `site` target, and project types now add or archive parts. Studio pages move to `/projects/$projectId/apps/$partId/pages/$pageId`, and old links redirect.

### Patch Changes

- Updated dependencies [6a2dfca]
  - @texivora/database@0.9.0
  - @texivora/kernel@0.8.0
  - @texivora/page-renderer@0.1.1

## 0.9.0

### Minor Changes

- e33c1e6: Publish sites automatically on save. The first save of a never-published project opens the publish dialog with auto publish on, the Publish button shows an icon with a tooltip while auto publish is on, publishing outcomes appear as short toasts, and Mod+Alt+P opens publishing.
- cc24c97: Store pages in the platform-neutral version 4 format, converting older pages on read so they look the same, and tell owners when a conversion changed something.
- 93985a1: Set a page's URL, search title and search description from the inspector. Published sites use them, and another page of the project cannot take the same URL.
- 8916b91: Download any release as a zip to host elsewhere, with a README on static hosting.
- 1f15ab9: Roll a site back by making an earlier release live from the publish dialog or the releases page. Rollback turns auto publish off, so the next save does not replace it.

  Every release has its own address while the site is published, such as `launch-v3.texivora.app` for release #3. New site addresses cannot end in `-v` and a number; sites that already have one keep it.

  The publish dialog has a fixed height and shows the five newest releases, with View all opening the project's releases page. The releases page, also linked from the project sidebar, lists every release and shows a read-only preview of each one.
- ddfbe6e: Add site publishing operations. Migration `0009` adds page and site slugs, a live release pointer and `project_releases`. `renderSite` renders every saved page, its stylesheet and a 404 page, and the backend's `project.publish`, `project.unpublish` and `project_releases.list` store releases in the optional `SITES` R2 bucket, which Studio binds locally.
- f58edfd: The save shortcut only saves when the Save button is enabled.

  The project sidebar stays open or hidden across pages, projects and reloads in a browser tab until you toggle it. It starts open on wide screens and hidden on phones, and only slides when you toggle it. Hovering a project in the rail previews it only while the sidebar is hidden.

  An open project's sidebar runs the full height of the window, and the header and canvas slide over to make room for it.

  The page name and page switcher sit above the page on the canvas instead of in the header, and split view's pane headers line up with the inspector header.

  The canvas view switcher shows which view is active, and Mod+Alt+1, 2 and 3 switch to the page, overview and split views.

  Choose the canvas view pages open in: your own default in Appearance settings, which a workspace and then a project can override. Migration `0013` adds the setting.

  Delete a page from the project sidebar, with its hover button or right-click menu.

### Patch Changes

- 704d638: Show why a page could not be loaded instead of a guess about permissions, show the cause of unexpected failures in local development, and apply pending local D1 migrations when the dev server starts or a migration file appears.
- 3f99166: Local development and browser tests no longer need Docker. Email sent locally stays in Wrangler's simulated Cloudflare email binding, viewable in its Local Explorer, instead of Mailpit. The `mailpit` delivery mode and `MAILPIT_URL` are removed.
- 06c9dfa: Publish a project's saved pages from the project header: choose a site address, see the public URL and whether saved changes are live, publish changes, unpublish and review the last ten releases.
- 4f69401: Signing out clears unsaved drafts and undo history from the browser tab, and closing a project's tab forgets its session. Each page keeps its own undo history and zoom while switching pages. Resizing text while editing it keeps the new text. The page name and page switcher move from above the canvas into the project bar.

  Elements pinned to both sides keep their size, and published pages place bottom and center pins at the bottom and middle of the window. Nested combined shapes open one level at a time and keep their parts in place, and links to a part of a combined shape go to the whole shape.

  Older site addresses that look like version addresses keep working. An automatic publish no longer undoes a rollback, a page that replaces a deleted Home keeps one address, and changing a published project to CMS or API/backend takes its site offline.
- 7fe650f: Share the release storage layout through the kernel's `releaseKey`, used by Studio publishing and the new sites Worker that serves live releases on `*.texivora.app`.
- Updated dependencies [e33c1e6]
- Updated dependencies [7bf84df]
- Updated dependencies [6a7fc07]
- Updated dependencies [32a9328]
- Updated dependencies [a4dd7e3]
- Updated dependencies [cc24c97]
- Updated dependencies [afea96a]
- Updated dependencies [93985a1]
- Updated dependencies [1f15ab9]
- Updated dependencies [4f69401]
- Updated dependencies [11e2cc8]
- Updated dependencies [ddfbe6e]
- Updated dependencies [7fe650f]
- Updated dependencies [f58edfd]
  - @texivora/database@0.8.0
  - @texivora/kernel@0.7.0
  - @texivora/page-renderer@0.1.0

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
