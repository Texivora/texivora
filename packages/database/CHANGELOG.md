# @texivora/database

## 0.12.0

### Minor Changes

- f376552: Each project has an image library: owners upload PNG, JPEG, WebP and GIF images up to 10 MB from the new Assets page, and everyone who can open the project sees them.

### Patch Changes

- 1bc3297: Studio has an **Open links in** setting: Current tab or New tab. You choose a default in Appearance, and a workspace or project can choose its own for everyone. Ctrl, Cmd and middle clicks always open a new tab.

## 0.11.0

### Minor Changes

- e81ef0c: Projects now store their theme. Migration `0017` gives every project the starter theme and keeps each saved theme as a revision. Owners save the theme against the revision they loaded; a save cannot delete a token a saved page still uses. Publishing renders the site with the saved theme, refuses pages that use a token the theme no longer has, and records the theme revision in the release, so the publish dialog shows a newer saved theme as a change. Saving the theme republishes sites that publish automatically.

## 0.10.0

### Minor Changes

- 0436203: New pages, including the starter Home page of a new project, now stack their content vertically and stretch it across the page, so elements line up without being placed by hand. Choose Free position in the page's Layout section to place elements anywhere. Existing pages keep their layout.

## 0.9.0

### Minor Changes

- 6a2dfca: Add project parts and targets. Pages belong to an app part, releases and the site address to its `site` target, and project types now add or archive parts. Studio pages move to `/projects/$projectId/apps/$partId/pages/$pageId`, and old links redirect.

## 0.8.0

### Minor Changes

- e33c1e6: Publish sites automatically on save. The first save of a never-published project opens the publish dialog with auto publish on, the Publish button shows an icon with a tooltip while auto publish is on, publishing outcomes appear as short toasts, and Mod+Alt+P opens publishing.
- 6a7fc07: Design pages in a device frame: Desktop, Laptop, Tablet or Phone. New pages and new projects' home pages start in Desktop (migration `0014`), and published pages fill the browser window instead of a fixed-width box.

  Pin elements to the left, right, center or both sides of their parent, so they follow the window on published pages. Moving and resizing keep the pins.

  Align elements to each other or to their parent, and distribute three or more evenly, from the inspector or with Alt shortcuts.

  Double-click the page to add text where you clicked, and double-click text to edit it in place.

  The inspector puts each setting on its own row, with the label on the left and the control on the right.
- cc24c97: Store pages in the platform-neutral version 4 format, converting older pages on read so they look the same, and tell owners when a conversion changed something.
- 93985a1: Set a page's URL, search title and search description from the inspector. Published sites use them, and another page of the project cannot take the same URL.
- ddfbe6e: Add site publishing operations. Migration `0009` adds page and site slugs, a live release pointer and `project_releases`. `renderSite` renders every saved page, its stylesheet and a 404 page, and the backend's `project.publish`, `project.unpublish` and `project_releases.list` store releases in the optional `SITES` R2 bucket, which Studio binds locally.
- f58edfd: The save shortcut only saves when the Save button is enabled.

  The project sidebar stays open or hidden across pages, projects and reloads in a browser tab until you toggle it. It starts open on wide screens and hidden on phones, and only slides when you toggle it. Hovering a project in the rail previews it only while the sidebar is hidden.

  An open project's sidebar runs the full height of the window, and the header and canvas slide over to make room for it.

  The page name and page switcher sit above the page on the canvas instead of in the header, and split view's pane headers line up with the inspector header.

  The canvas view switcher shows which view is active, and Mod+Alt+1, 2 and 3 switch to the page, overview and split views.

  Choose the canvas view pages open in: your own default in Appearance settings, which a workspace and then a project can override. Migration `0013` adds the setting.

  Delete a page from the project sidebar, with its hover button or right-click menu.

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
