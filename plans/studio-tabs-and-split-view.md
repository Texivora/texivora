# Studio tabs and split view plan

Owners want several things open at once: a page and another page, a Web app page beside its Mobile app page, a page beside its releases. Studio has two limits today:
- **One tab per project.** `tabIdentity()` keys every path under `/projects/{id}` to that project, so navigating replaces the project's tab, and closing it discards every draft in the project.
- **Split view within one app.** The canvas split holds two pages of the route's app, and its `pages` search parameter names page IDs only.

This plan separates the two ideas:
- **Tabs** are independent places, each with its own sidebar.
- **Split view** shows several resources of one project inside a single tab.

## Decisions

Confirmed on 2026-12-13, in the discussion that followed composable projects slice 2.

1. **Tabs are per resource.** A tab shows one thing: a page, a releases list, a release, or a list such as Projects. Several tabs may show the same project. Ctrl-click, middle-click and **Open in new tab** open a new tab; a plain click navigates the current tab.
2. **Tabs never split.** Each project has its own sidebar, so a split across projects would have no single project for the sidebar, header and Publish to act on. Split view lives inside a tab and holds resources of that tab's project only, from any of its apps.
3. **Layouts are templates designed for more than two panes.** Version 1 offers two-pane layouts only. The model, the URL and the picker take any template, so three- and four-pane layouts are a later change to the template list, not a redesign.
4. **Resting on a sidebar row opens a layout picker.** Keeping the pointer still on a row for 3.5 seconds shows the layout templates beside it, as Windows snap layouts do. Each template is drawn with its zones, and clicking a zone opens the resource there. The long delay means moving down the sidebar never opens a picker. Leaving the row before then, pressing a key, scrolling or starting a drag cancels it, and leaving both the row and the picker closes it.
5. **Open in split view in the row menu replaces the inactive pane.** With no split open, it opens the default two-pane layout with the resource on the right. With a split open, it replaces the pane focused most recently before the current one. If the resource is already in a pane, that pane takes focus instead.
6. **Sidebar rows drag into the split.** Dragging a row over the content shows where it can land: the middle of a pane replaces it, the edge of a pane splits it, and a strip of layout templates at the top places it by zone. Dropping on the tab bar opens it in a new tab. Every drop has a menu or keyboard equivalent.
7. **Only the focused pane is edited.** The sidebar, header, inspector, Publish and keyboard shortcuts act on the focused pane. Other panes show the latest draft or saved content, and one click focuses them. This keeps today's companion model, so there is still one form and one undo history in use at a time.
8. **Drafts stay keyed per page.** Two tabs or panes on one page share its draft and undo history, so they cannot conflict. Closing a tab discards a page's session only when no other open tab still shows that page.
9. **Open tabs survive a reload.** The tab list and each tab's layout persist in session storage, per browser tab, like the sidebar preference.

## Design

### Tabs

A tab becomes `{ id, href }` with a generated ID, instead of an identity derived from the path. The tab bar labels it with the resource and its project, such as "Home · Todo app", using the project icon.

- **Navigating** updates the current tab's `href`.
- **Opening a new tab** appends a tab after the current one and focuses it.
- **Recent** in the command menu lists resources, not projects.
- **Closing** follows decision 7. The project's session is forgotten only when its last tab closes.

Every sidebar row and command menu result is a real link. Each row's menu gains **Open in new tab** and **Open in split view**, for:
- pages of every app;
- Releases;
- each release;
- an app row, which opens its first page.

### Split view

A split has a **layout template** and one **pane** per zone. Each pane holds a project resource reference:

```ts
type PaneResource =
  | { kind: 'page'; part: string; page: string }
  | { kind: 'releases'; part: string }
  | { kind: 'release'; part: string; release: number };
```

Version 1 templates, all side by side:
- halves;
- two thirds left;
- two thirds right.

Templates for later, from the same model:
- top and bottom halves;
- three columns;
- one left beside two stacked right;
- a wide centre between two narrow columns;
- a two by two grid.

**Divider sizes.** Panes are resized by dragging the dividers between them, using the shadcn Resizable component (`react-resizable-panels`), which nests for the later templates. Sizes are presentation state, kept per tab in session storage. Choosing a template resets them.

**Empty zones.** A zone the picker leaves empty shows a chooser of the project's resources, grouped by app, like snap assist. Closing a pane removes its zone. When one pane is left, the split ends.

### Drag and drop

Every sidebar row that names a resource is a drag source: pages of every app, Releases, each release and app rows. While a row is dragged over the content:

- **The middle of a pane** highlights the whole pane; dropping replaces its resource.
- **The left or right edge of a pane** highlights half of it; dropping splits that pane, using the template that results. With no split open this starts the halves layout, so a drag can open split view. Edges that would need a template that doesn't exist yet, such as a third pane in version 1, don't highlight.
- **A strip of layout templates** slides in at the top of the content, as Windows shows snap layouts when a window is dragged to the top of the screen. Dropping on a zone places the resource there and switches to that template.
- **The tab bar** accepts the drop as Open in new tab.

The editor already uses React DnD with a multi-backend for the canvas and the Layers list. React DnD allows one HTML5 backend per window, so the provider moves from the page editor form up to the Studio shell, and resources get their own drag type so they never drop onto the canvas or into Layers. Drop zones are announced to assistive technology, and the row menu covers every drop for keyboard users.

### URL

The URL still describes the screen:
- The **path** is the focused pane's resource, so links, reload, Back and the existing route loaders and authorization work unchanged.
- **Validated search parameters** describe the split:
  - `layout`: the template ID; absent means no split.
  - `slot`: the focused pane's zone.
  - `panes`: the other zones' resources in zone order, `null` for an empty zone.

Focusing another pane navigates to its resource's route and moves the previous pane into the freed zone, so the arrangement doesn't change.

The canvas `split` mode and its `pages` parameter are replaced by this. Old links that use them are read once and rewritten as a halves layout with two page panes.

### Rendering

TanStack Router renders one location, so only the focused pane is a route. Every other pane renders a **pane view** chosen by its resource kind:
- **page:** the companion board that split view uses today, loading the page through its own app;
- **releases:** the releases list;
- **release:** the read-only, sandboxed release preview.

Each view loads its data with the same query options and server functions as its route, so authorization is unchanged. Resources that are missing, archived or not allowed show the same messages their routes show. Later, plugins contribute pane views for their own resources, in line with Studio being built from plugins.

### Mobile apps in panes

A pane draws a page in its own device frame (Desktop, Laptop, Tablet or Phone), as the editor does today, so a page set to the Phone frame already shows at phone width beside a desktop page. New pages start in the Desktop frame whatever their app, so a new Mobile app page looks like a web page until it is switched to Phone. Starting pages in their app's frame comes with the base size class in format slice 4.

### Linked panes (later)

Copying an app (composable projects slice 3) records the page and element each copy came from. That lets a later slice:
- open a page's counterpart in the other app;
- highlight the copied element when its source is selected;
- offer to apply a change to the counterpart.

Pages stay copied, not linked.

### Side rail

Two shell changes ride with slice 1, since it already reworks the shell:

- **Out of date notice.** `UpdateNotice` shows a toast that never closes when a newer Studio version is deployed. It becomes a download icon in the side rail, above the account menu. Clicking it refreshes. If a page has unsaved changes, it asks first rather than relying on the browser's leave warning.
- **What's new on hover.** Hovering or focusing the download icon opens a hover card with the new version, a reminder to save first, a Refresh button and the changes since the running version:
  - The build bundles Studio's user-facing release notes (see below) with the Worker as structured entries: a version, then its changes.
  - `/api/version` returns the entries newer than the version the browser is running, which it sends as a validated `since` parameter, newest first. More than five versions collapse into "and N earlier updates".
  - Summaries render as plain text with inline code, never as raw HTML.
  - The changelog is public product information, so the endpoint needs no session, as `/api/version` doesn't today.
- **Back to website.** The arrow button at the foot of the side rail moves into the account menu as a **Back to website** item, so the foot of the rail holds only the account menu and, when there is one, the update icon.

### Release notes for users

Changeset summaries are written for developers and mention routes and operation names, such as `part.add`, so they aren't shown to users as they are. A cheap or free model on OpenRouter rewrites them:

- **When:** once per release, when the Changesets release pull request is created or updated, not when Studio runs. Each note is generated once, costs nothing per visitor, and needs no model key in the Worker.
- **Input:** the new `CHANGELOG.md` sections for Studio, with commit hashes and "Updated dependencies" lines removed. They are already public, so nothing private goes to the model.
- **Output:** a short, plain-language list of changes for each version, validated with Zod and committed as `apps/studio/release-notes.json` in the release pull request. Merging that pull request is the review; owners can edit the file first.
- **Rules for the prompt:** describe what users can now do or what was fixed; leave out routes, operation names, internal package names and changes with no visible effect; never invent anything not in the input.
- **Failure:** if the model is unavailable or its output fails validation, the version gets "Fixes and improvements", and the release pull request says so.
- **Key:** an OpenRouter key stored as a GitHub Actions secret, used only by this job.

## Delivery sequence

Each slice is one branch, which may hold several commits, with its own changeset, tests and documentation.

1. **Tabs per resource.** Tab IDs, several tabs per project, Open in new tab on every sidebar row and command menu result, labels, closing by decision 8, persistence, the side rail changes and generated release notes. Browser tests cover two tabs on one page sharing a draft, and closing one keeping it.
2. **Split view in a project.** Templates, the URL parameters, focus moves, pane views for pages, releases and a release, the row layout picker, Open in split view, dragging rows into panes, edges, the template strip and the tab bar, empty-zone choosers, dividers, and conversion of old `canvas=split` links. Browser tests cover a Web app page beside a Mobile app page, replacing the inactive pane, placing by zone, starting a split by dragging, and reload.
3. **More templates.** Three- and four-pane layouts, once two panes have been used for a while.
4. **Pages start in their app's frame**, so Mobile app pages open at phone width, with the base size class in format slice 4.
5. **Linked panes**, after composable projects slice 3.

Order against the other plans, confirmed on 2026-12-13 and since carried out:
1. Format slice 2, auto-layout editing, is next. It is the main remaining editor change and the path to mobile apps.
2. Slice 1 here can run alongside it, because it changes the shell and tab state but not the editor.
3. Slice 2 here waits until format slice 2 has merged. It replaces the editor's split and moves the drag provider, which would collide with the auto-layout drag work.
4. Format slices 3 and 4, then composable projects slice 3, follow as in the [composable projects plan](composable-projects.md).

## Status

Slice 1 was implemented on 2026-12-13 and recorded in the [decision register](../docs/decisions.md). Closing follows decision 8 per project: a project's drafts are kept while any tab shows the project. The first part of slice 2, project split view with templates, Open in split view and resizable panes, was implemented on 2026-12-13 on top of format slice 2's branch. The layout picker on resting over a sidebar row and dragging rows into the split remain. Slice 4 is done: pages start in their app's frame. Slices 3 and 5 are not started. None of what is left is scheduled; the [static site essentials plan](static-site-essentials.md) comes first.

## Open questions

- Keyboard shortcuts for moving focus between panes and for Open in split view, chosen in slice 2 alongside the existing `studioKeys`.
- Whether the tab label follows the focused pane or names the split, such as "Home + Releases".
- How many tabs to keep before the oldest unused tab's session is forgotten.

## Risks

- **Pane views drifting from routes:** a pane view and its route must show the same content and messages. Each should be built from the same components, and browser tests should open each resource both ways.
- **Memory:** every pane loads its own page and query data. Capping panes per tab and forgetting sessions of closed tabs keeps this bounded.
- **Single-part projects:** a project with one page and no split must look exactly as it does today.
