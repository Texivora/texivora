# @texivora/studio

## 0.17.1

### Patch Changes

- 496fa28: Owners can publish sites from Studio in production, to `<address>.texivora.app`.

## 0.17.0

### Minor Changes

- e387e51: Theme spacing tokens and text styles shrink on tablets and phones with the rest of an adapting page, in Studio and on published sites.
- 35a9fbc: A new app can start as a copy of an existing app, keeping how every page looks on each screen size.
- e643640: Pages can show images from the project's library. Place them with the new Image tool, drop image files on the canvas, or drag them from the library onto a page. Published sites carry their own copies.
- dc30696: Phone-first pages keep their content in a centered column on tablets and desktops, and any page can set a Content width for its content.
- f376552: Each project has an image library: owners upload PNG, JPEG, WebP and GIF images up to 10 MB from the new Assets page, and everyone who can open the project sees them.

### Patch Changes

- e864409: The asset library shows images while they upload, previews an image when you click it, has a right-click menu to preview, download or delete, and asks to confirm a delete on the card instead of in a dialog. Images used on pages show a link badge that lists those pages on hover, and the preview lists them too. The preview has its own address (`?preview=` and the image's ID), says so when that image is not in the library, opens as a drawer on small screens, steps between images with the arrow keys or its buttons, and offers Download and Delete. Uploads and deletes only show a toast when they fail. The Assets page opens in a tab of its own, named Assets.
- 97eb3c9: The application icon picker reads the open application from the settings instead of a prop.
- 1bc3297: Studio has an **Open links in** setting: Current tab or New tab. You choose a default in Appearance, and a workspace or project can choose its own for everyone. Ctrl, Cmd and middle clicks always open a new tab.
- a5d7a59: Studio's route files are laid out in nested folders. Every address stays the same.
- 7b088f5: Opening something in a new tab now selects the tab that already shows it instead of opening a second one, and following a link to something another tab shows switches to that tab.
- 0c37a62: The page editor chooses between its editor, loading, error and unavailable states with early returns.
- af0dcf2: The project asset library keeps its toolbar while it loads or fails to load, and Retry loads it again.
- a65a8a9: The releases screen keeps its toolbar while it loads or fails to load, and a releases pane in split view shows its own loading and error states instead of blanking the screen.
- b345f09: Studio's components read the open project and its view settings from the address themselves instead of having them passed in. Nothing changes for people using Studio.
- 28ecc18: The settings overlay loads the workspace or project it shows through the router, so a section never renders without its data and an unavailable one shows a single message.
- 19b9c6e: Image alt text keeps the spaces you type, image resize handles stay reachable, new images fit inside a padded container, and release previews show the release's own image copies. Asset usages link only to editors you can open, and focus returns to the asset after a preview closes. A command picker action and a reload select the tab that already shows the resource, Search Studio follows the **Open links in** setting, and shared projects follow their workspace's choice.
- 8340dc5: The projects list shows its New project button while it loads, and the projects and workspaces lists render through React Layout states.
- 6cb2805: The project theme keeps its toolbar while it loads or fails to load, and Retry loads it again.
- Updated dependencies [e387e51]
- Updated dependencies [e864409]
- Updated dependencies [35a9fbc]
- Updated dependencies [1bc3297]
- Updated dependencies [e643640]
- Updated dependencies [dc30696]
- Updated dependencies [f376552]
- Updated dependencies [19b9c6e]
  - @texivora/kernel@0.14.0
  - @texivora/page-renderer@0.5.0
  - @texivora/backend@0.13.0

## 0.16.1

### Patch Changes

- 5c545ce: Studio finds a project's open parts, apps and Web apps with typed-natural-query instead of hand-written part predicates.

## 0.16.0

### Minor Changes

- 8cfbe64: Pages adapt to tablets and phones on their own. Rows wrap on tablets and become columns on phones with the same alignment, elements wider than the screen fit it, and large text and spacing shrink. Changes made on Tablet or Phone still win, inspector sections mark what was adapted with an option to keep the desktop values, and a page can turn **Adapt automatically** off. Page documents are version 7 and the renderer is version 9.
- 7210eca: Edit a page's Tablet and Phone layouts. With another size class selected, changes to sizes, positions, layout and appearance apply to that class only, inspector sections mark what the class changes with a reset, elements can be hidden in one class, and deleting asks whether to hide the element there instead.
- 0a971c8: Elements placed in the center of a free page or container are pinned to the center, so they stay centered on wider and narrower screens and on the published site. Elements near the right edge are pinned to the right, and elements spanning the width to both sides.

### Patch Changes

- Updated dependencies [8cfbe64]
  - @texivora/kernel@0.13.0
  - @texivora/page-renderer@0.4.0
  - @texivora/backend@0.12.2

## 0.15.0

### Minor Changes

- ff1b189: Studio previews pages in each size class. A switcher in the project header shows an app's pages as Desktop, Tablet or Phone, with the class the app is designed in marked. Canvases draw each class's overrides at its width, and other classes are read only until editing overrides arrives.

### Patch Changes

- Updated dependencies [7a13951]
- Updated dependencies [6af226d]
  - @texivora/kernel@0.12.0
  - @texivora/page-renderer@0.3.0
  - @texivora/backend@0.12.1

## 0.14.0

### Minor Changes

- 5500653: Studio has a theme editor. Open Theme from the project sidebar, as a tab or beside a page in split view, to add, rename, reorder and delete colors, spacing, radii and text styles, choose the colors the published site uses, or randomize the starter tokens, with a live light and dark preview. Unsaved theme changes survive reloads until they are saved or discarded, and every canvas in the project draws with them. A header button shows canvases in light or dark colors.
- 9e44d8c: The inspector binds fields to theme tokens. Fill, text color, border color, corner radius, gap and padding have a token button; a bound field shows the token's name, follows changes to the theme, and can be detached back to a value. Text elements take a text style, which detaches when one of its fields is edited. Elements that use a token the theme no longer has show a warning with a way to detach them.

### Patch Changes

- e81ef0c: Projects now store their theme. Migration `0017` gives every project the starter theme and keeps each saved theme as a revision. Owners save the theme against the revision they loaded; a save cannot delete a token a saved page still uses. Publishing renders the site with the saved theme, refuses pages that use a token the theme no longer has, and records the theme revision in the release, so the publish dialog shows a newer saved theme as a change. Saving the theme republishes sites that publish automatically.
- 635a565: Pages can now refer to project theme tokens. The kernel defines the project theme (colors with light and dark values, spacing, radii and text styles), the starter theme every project will start with, and a randomizer that rerolls the starter tokens into a new palette, roundness and font pairing while keeping text readable. Page documents move to version 5, which adds token references and letter spacing; version 4 pages read unchanged. The page renderer publishes theme colors as CSS custom properties in `_site/theme.css`, with light, dark or the visitor's color scheme, and resolves the other tokens when rendering. Releases record document version 5.
- Updated dependencies [5500653]
- Updated dependencies [e81ef0c]
- Updated dependencies [635a565]
  - @texivora/kernel@0.11.0
  - @texivora/page-renderer@0.2.0
  - @texivora/backend@0.12.0

## 0.13.0

### Minor Changes

- c87bbbe: Dragging an element onto a stack on the canvas now places it in the stack's flow, at the line that shows where it goes, instead of turning the stack into a free container. Dragging within a stack reorders it, and elements moved into a free container keep their place on the page. The Layout section sets a stack's alignment from a grid, spaces its children out or stretches them, wraps horizontal stacks and sets padding per side. Hovering a selected stack shades its padding and the gaps between its children. Absolute position takes a stack's child out of its flow, so it can be pinned, such as a badge in a card's corner. Switching a free container to a stack lines its children up in the order they sit on the page, and elements drawn in a stack go where they are drawn and fit across it. The arrow keys along a stack move the selected element one place. Fill is offered only inside stacks and Hug only for elements with content, and resizing one side of an element no longer turns the other side's Fill or Hug into a fixed size.
- 340ec3b: Split view now belongs to the project instead of one app's pages. Put a Web app page beside a Mobile app page, or a page beside its releases, with **Open in split view** in the menus of pages, apps, Releases and releases. Choose halves or a two-thirds layout from the pane header, and drag the divider to resize the panes. One click on a pane makes it the one you edit. Links to the old split view still open it.
- 0436203: New pages, including the starter Home page of a new project, now stack their content vertically and stretch it across the page, so elements line up without being placed by hand. Choose Free position in the page's Layout section to place elements anywhere. Existing pages keep their layout.
- 2a6e4bd: Studio tabs now show one resource each, such as a page, Releases or a release, so several tabs can be open on one project. Ctrl-click, Cmd-click or middle-click on a link, or **Open in new tab** in the menu of a page, app, Releases or release row, opens it in a new tab, and the new tab button opens what the command menu finds in one. A new project opens in its own tab. Each tab shows an icon of what it is, such as the app's icon for a page of a Web or Mobile app, and its name, adding the project only when two open tabs share a name. Resting on a tab for 1.5 seconds previews what it shows. Tabs come back after a reload, and the command menu and Studio home list recent resources. A project's unsaved drafts are kept until its last tab closes.
- e471f96: When a newer Studio is deployed, a download icon appears in the side rail instead of a toast that never closes. Hovering or focusing it shows the new version and what changed since the running one, and clicking it refreshes, asking first when pages have unsaved changes. `/api/version` lists those changes when given the running version as `since`. **Back to website** moves from the foot of the side rail into the account menu. `@texivora/ui` adds a `HoverCard` component.

### Patch Changes

- 9992030: The **New page** dialog now names the app the page joins and has a labelled name field with **Cancel** and **Create page** buttons. Cancelling clears what you typed. The project header has a **New page** button, with a tooltip naming the app.
- 4a3b38f: The project sidebar no longer repeats the project's parts as a summary line, such as "Web app + Mobile app + Backend", above the parts list.
- 04f1b3d: Split view fixes: the editor and Releases now lay out by the width of their pane, so a narrow pane stacks the inspector or release list instead of pushing the canvas or preview out of view. Each pane keeps its own zoom, even when both show the same page, and one click focuses the copy of a page shown twice. Closing the page beside an empty pane ends the split, **Open in split view** works from a release's menu inside a pane, Ctrl-clicking a link opens it alone in a new tab, and opening a split keeps a previewed page in preview.
- 9ab33d1: Each Studio release now records user-facing release notes in `apps/studio/release-notes.json`, written by a low-cost OpenRouter model from the developer changelog when the release pull request is prepared. The side rail's update card shows them.
- 15cd258: Browser Back and Forward return to the Studio tab that showed each page instead of replacing the current tab. Refreshing Studio after confirming in its dialog no longer asks again. Recent keeps the Releases list and each release as separate entries. **Open in new tab** items and Recent rows are links again, so the browser can copy them or open them in a browser tab.
- Updated dependencies [340ec3b]
- Updated dependencies [0436203]
- Updated dependencies [e471f96]
  - @texivora/ui@0.7.0
  - @texivora/kernel@0.10.0
  - @texivora/backend@0.11.1
  - @texivora/page-renderer@0.1.3

## 0.12.1

### Patch Changes

- 0b5f6d8: Studio's presentational components are now composed at their call sites from small primitives that take children and native props, instead of templates configured by custom props. `ColorInput` in `@texivora/ui` is now a family of parts (`ColorInput`, `ColorInputTrigger`, `ColorInputSwatch`, `ColorInputValue`, `ColorInputContent` and `ColorInputTitle`), and a `SegmentedControl` (a radio group drawn as joined buttons) is added. Text alignment in the inspector uses it, so the arrow keys select an alignment. Nothing else changes for people using Studio.
- Updated dependencies [0b5f6d8]
  - @texivora/ui@0.6.0

## 0.12.0

### Minor Changes

- 9dace7c: Add parts to a project from Add to project in the project sidebar or the command menu, and restore archived parts there. Projects with more than one open part list their parts in the sidebar, where each can be renamed or archived. The header and the page list act on the open app, so Publish shows only in a Web app.

## 0.11.0

### Minor Changes

- 7ddce63: Replace project types with starting points. Creation asks for a starting point (Website, Web app with backend, Mobile app, Backend only or Blank), project types can no longer be changed, and new `part.add`, `part.archive`, `part.restore` and `part.rename` operations change a project's parts. Publishing and releases act on the Web app: the releases page moves to `/projects/$projectId/apps/$partId/releases` and release downloads to `/api/projects/$projectId/apps/$partId/releases/$releaseId/export`.

### Patch Changes

- Updated dependencies [7ddce63]
  - @texivora/kernel@0.9.0
  - @texivora/backend@0.11.0
  - @texivora/page-renderer@0.1.2

## 0.10.0

### Minor Changes

- 6a2dfca: Add project parts and targets. Pages belong to an app part, releases and the site address to its `site` target, and project types now add or archive parts. Studio pages move to `/projects/$projectId/apps/$partId/pages/$pageId`, and old links redirect.

### Patch Changes

- 90e2783: Escape closes the application icon picker again after choosing a custom monogram color.
- Updated dependencies [6a2dfca]
  - @texivora/kernel@0.8.0
  - @texivora/backend@0.10.0
  - @texivora/page-renderer@0.1.1

## 0.9.0

### Minor Changes

- 01e5125: Canvas selection respects groups: a click selects the outermost group and dragging moves it, double-click steps into a group, Ctrl/Cmd-click selects the element directly, and Shift-click toggles selection.

## 0.8.0

### Minor Changes

- e33c1e6: Publish sites automatically on save. The first save of a never-published project opens the publish dialog with auto publish on, the Publish button shows an icon with a tooltip while auto publish is on, publishing outcomes appear as short toasts, and Mod+Alt+P opens publishing.
- 7bf84df: Combine two or more shapes into one by union, subtract, intersect or exclude, from the canvas menu or the inspector. The shapes stay editable inside the combined shape, its operation can be changed in the inspector, and ungrouping splits it again. Published pages show the combined outline, with circles and rounded corners kept exact.
- 6a7fc07: Design pages in a device frame: Desktop, Laptop, Tablet or Phone. New pages and new projects' home pages start in Desktop (migration `0014`), and published pages fill the browser window instead of a fixed-width box.

  Pin elements to the left, right, center or both sides of their parent, so they follow the window on published pages. Moving and resizing keep the pins.

  Align elements to each other or to their parent, and distribute three or more evenly, from the inspector or with Alt shortcuts.

  Double-click the page to add text where you clicked, and double-click text to edit it in place.

  The inspector puts each setting on its own row, with the label on the left and the control on the right.
- 32a9328: Undo and redo page changes with the buttons beside Save or with `Mod+Z`, `Mod+Shift+Z` and `Mod+Y`.

  Combined shapes move as one: clicking any shape inside selects the whole shape, and double-clicking picks the shape inside.

  Line text up at the top, middle or bottom of its box, as well as left, center, right or justified, from icon toggles in the inspector.

  The live release is served at the site's main address only; its version address redirects there. Release previews in Studio follow their links to other pages, sections and outside addresses.

  On phones, the page builder shows a message that it does not work on mobile instead of a cramped editor.

  Device frames have icons, the active canvas view is highlighted, canvas menu shortcuts line up on the right, and the inspector no longer scrolls sideways.
- a4dd7e3: Rotate elements from the inspector or by dragging the handle above them, with Shift for 15 degree steps.

  Every color control uses a full color picker with opacity, which opens beside the inspector. Borders can be removed, and `Mod+A` selects everything on the page.

  Combined shapes with an action link from their outline on published pages.

  The live release is marked with a green dot, the project type moves into the project actions menu, Save is an icon button, and the floating inspector stays below the header.
- cc24c97: Store pages in the platform-neutral version 4 format, converting older pages on read so they look the same, and tell owners when a conversion changed something.
- 93985a1: Set a page's URL, search title and search description from the inspector. Published sites use them, and another page of the project cannot take the same URL.
- 06c9dfa: Publish a project's saved pages from the project header: choose a site address, see the public URL and whether saved changes are live, publish changes, unpublish and review the last ten releases.
- 8916b91: Download any release as a zip to host elsewhere, with a README on static hosting.
- 1f15ab9: Roll a site back by making an earlier release live from the publish dialog or the releases page. Rollback turns auto publish off, so the next save does not replace it.

  Every release has its own address while the site is published, such as `launch-v3.texivora.app` for release #3. New site addresses cannot end in `-v` and a number; sites that already have one keep it.

  The publish dialog has a fixed height and shows the five newest releases, with View all opening the project's releases page. The releases page, also linked from the project sidebar, lists every release and shows a read-only preview of each one.
- 95bca25: Selection, zoom and the focused pane stay out of the URL. Studio remembers them per page in this browser tab, along with unsaved drafts and each project's sidebar, so they survive reloads and never mix between projects.

  The header splits into two bars: tabs and search on top, and the open project's controls below. On tablets the inspector takes the bottom half and collapses downward, and the canvas tools stand on the right edge with quick properties beneath them.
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
- afea96a: Add `@texivora/page-renderer`, which computes element styles, content-sized page height and section anchors, and renders a page document to escaped static HTML and a deterministic stylesheet for publishing. Studio's canvas now takes its element styles from it, with no visible change.
- 405df35: Keep production publishing off until the sites bucket is set up, and document how to set it up and how published sites are isolated.
- 4f69401: Signing out clears unsaved drafts and undo history from the browser tab, and closing a project's tab forgets its session. Each page keeps its own undo history and zoom while switching pages. Resizing text while editing it keeps the new text. The page name and page switcher move from above the canvas into the project bar.

  Elements pinned to both sides keep their size, and published pages place bottom and center pins at the bottom and middle of the window. Nested combined shapes open one level at a time and keep their parts in place, and links to a part of a combined shape go to the whole shape.

  Older site addresses that look like version addresses keep working. An automatic publish no longer undoes a rollback, a page that replaces a deleted Home keeps one address, and changing a published project to CMS or API/backend takes its site offline.
- 11e2cc8: Scale the editable shapes inside combined geometry when resizing with handles or inspector dimensions, including nested combinations and live drag previews.

  Replace the entire Studio builder on phones with a full-screen unsupported message, without a header, navigation, editor controls or command shortcuts.

  Fit a combined shape's box to the outline it makes, so it selects, moves and resizes by the new shape. The shapes it was made from no longer show outlines or catch clicks until you double-click into it. Combined shapes inside another combined shape no longer paint over the result, so combining combined shapes shows the new outline.
- ddfbe6e: Add site publishing operations. Migration `0009` adds page and site slugs, a live release pointer and `project_releases`. `renderSite` renders every saved page, its stylesheet and a 404 page, and the backend's `project.publish`, `project.unpublish` and `project_releases.list` store releases in the optional `SITES` R2 bucket, which Studio binds locally.
- Updated dependencies [e33c1e6]
- Updated dependencies [7bf84df]
- Updated dependencies [6a7fc07]
- Updated dependencies [704d638]
- Updated dependencies [32a9328]
- Updated dependencies [a4dd7e3]
- Updated dependencies [3f99166]
- Updated dependencies [cc24c97]
- Updated dependencies [afea96a]
- Updated dependencies [93985a1]
- Updated dependencies [06c9dfa]
- Updated dependencies [8916b91]
- Updated dependencies [1f15ab9]
- Updated dependencies [4f69401]
- Updated dependencies [11e2cc8]
- Updated dependencies [ddfbe6e]
- Updated dependencies [7fe650f]
- Updated dependencies [f58edfd]
  - @texivora/backend@0.9.0
  - @texivora/ui@0.5.0
  - @texivora/kernel@0.7.0
  - @texivora/page-renderer@0.1.0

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
