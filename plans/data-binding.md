# Data binding plan

Steps 4 to 6 of this plan are replaced by the [page data plan](page-data.md), which brings data into pages through variables and queries instead of bindings on elements. Steps 1 to 3 stand.

This plan covers the next builder slice: a project stores its own content in collections, and pages show it. Today every page is hand-placed elements, so a blog, a menu or a product list means copying elements by hand and editing each copy. The [composable projects plan](composable-projects.md) describes where this leads: a Backend part with collections, a list that shows Todos and a button that creates one. This plan delivers the part that fits published sites as they are today, and leaves the rest to a later plan.

## Goal

An owner adds a Backend part, creates a collection such as Posts with a few fields, and adds items in Studio. On a page, they set a rectangle or group to repeat for each Post. The text and images inside it each show a field of the item. They can also give the collection a page that each item gets at its own address, such as `/posts/<item>`. The canvas shows the real items while they edit. Publishing renders every published item into the static site, and publishing an item again updates the site when auto publish is on. Draft items never become public.

## Scope

- Collections in the Backend part: a name, an address segment and up to 30 typed fields.
- Items: create, edit, reorder, publish, unpublish and delete in Studio, with revision checks and audit.
- Bindings in page documents: a rectangle or group repeats once per item of a collection, with a filter, a sort and a limit. Text, image and link properties inside it take a field of the item.
- Item pages: a page bound to a collection is rendered once per published item, at `<page slug>/<item slug>`.
- Studio: a Backend part screen with the collections, an items table and an item form; a binding section in the inspector; the canvas renders bindings with real items, or sample items when a collection is empty.
- Publishing: bindings resolve at publish time into static HTML, so published sites stay script-free. Saving a published item republishes the site when auto publish is on.
- Copying an app keeps its bindings, as the composable projects plan requires.

## Out of scope

- **Writes from a published site**, such as a form or a button that creates a todo. They need code running on the site, end-user identity, spam and abuse limits, and a change to the script-free security model. They get their own plan, which builds on these collections.
- **A headless content API** for other sites (stage 6, SW Mirsky). The storage here is designed so a read-only API of published items can be added without migrating data.
- Relations between collections, rich text, per-item permissions, localization, scheduled publishing and item history beyond audit.
- Mobile app runtime data. Mobile pages can be bound in the editor, but they resolve like web pages only once mobile builds exist.

## Decisions

1. **Read at publish time, not at runtime.** Published sites are static and script-free under a strict content security policy ([security](../docs/security.md#published-sites)). Resolving bindings while rendering keeps that model unchanged: no customer code, no public API and no end-user identity to protect. A site shows content as of its latest release, and auto publish keeps that current.
2. **Generic tables in the shared D1 database.** Collections and items are rows scoped by project, and an item's values are one JSON document validated against its collection's fields. Per-project databases or a table per collection would need runtime DDL and migrations per customer. The JSON shape stays small enough for D1 at this stage. The stage 6 storage spike can still move item values elsewhere behind the same service, since nothing outside the service reads the column.
3. **Fields are typed and versioned with the collection.** Field types for this slice: text, long text, number, yes or no, date, image (an asset in the project library), link (a URL or a page) and choice. Each field has a stable ID, so renaming a field never breaks a binding. Removing a field keeps stored values until the item is next saved, and bindings to it show nothing.
4. **Bindings live in the page document.** A rectangle, including a group, gains an optional `repeat` (collection ID, filter, sort, limit). The `text` of a text or rectangle, an image's `assetId` and `alt`, and a `navigate` or `openUrl` action's target can be a binding to a field ID instead of a literal. This is page document version 10, with a migration that changes nothing in existing pages. Size classes can't change a binding, as they can't change content today.
5. **Drafts stay private.** An item has a draft and a published value. Studio's canvas shows drafts to the people who can edit; a release only ever contains published values. Unpublishing an item removes it from the next release.
6. **Items are part of a release.** A release records which item revisions it rendered, so a release's export and preview stay exactly what was published, as image copies do today.
7. **Project roles decide who edits what.** A project grant gets a role instead of always being `client`. Every mutation is revision-checked and audited.

   | Role         | Items                     | Collection fields, pages and theme | Publish the site                                       | Sharing and project settings |
   | ------------ | ------------------------- | ---------------------------------- | ------------------------------------------------------ | ---------------------------- |
   | **Owner**    | Edit and publish          | Edit                               | Yes                                                    | Yes                          |
   | **Designer** | Edit and publish          | Edit                               | Yes                                                    | No                           |
   | **Editor**   | Edit and publish          | No                                 | No, but publishing an item still triggers auto publish | No                           |
   | **Viewer**   | Read published items only | No                                 | No                                                     | No                           |

   Owner is the workspace owner, as today. Today's `client` grants become Viewer, which keeps what they can do. Roles map to permissions checked on the server, following the grant shape in [security](../docs/security.md), so later roles and plugin permissions add to the same check.

## Design

### Data

- `project_collections`: id, project, part (the Backend part), name, slug, fields (JSON, validated), revision, timestamps and soft delete. Slugs are unique per project among undeleted collections.
- `collection_items`: id, collection, slug, position, draft values (JSON), published values (JSON or null), published revision, revision, timestamps and soft delete. Slugs are unique per collection and derived from a title field unless set.
- `release_items`: release, item and the published revision it rendered.
- Limits: 30 fields per collection, 64 KB of values per item and 1,000 items per collection for this slice, checked on the server.

### Kernel

- `collectionField` and `collectionFields` schemas with the field types above, and `itemValues(fields)` that builds the Zod schema for an item's values.
- Page document version 10: `repeat` on rectangles and groups, and bindings on text, image and action properties, with filters limited to equality and comparison on one field, plus sort and limit.
- `resolveBindings(document, items)`, a pure function that expands repeats and fills bound properties. Studio's canvas and the renderer both use it, so what you edit is what publishes.

### Backend

- A `Collections` service with collection and item operations, authorized like page operations and audited (`collection.created`, `collection.fields_changed`, `item.published` and so on).
- Publishing reads published items for every collection its pages bind to, renders item pages and records `release_items`. Images used by items are copied into the release like page images.
- Saving or publishing an item runs auto publish once per save, as saving a page does.

### Renderer

- Expands repeats and bound properties through `resolveBindings` before rendering, so the output is the same static HTML and CSS as today.
- Item pages render to `<page slug>/<item slug>/index.html`. A link bound to an item page links to that address.
- An empty list renders nothing, and the page can show an empty state element placed after it.

### Studio

- The Backend part screen lists collections. A collection opens an items table with search, and an item opens a form built from its fields. Creating a collection starts from a few presets (Posts, Products, Team members, Blank).
- The inspector gets a **Data** section: on a rectangle or group, **Repeat for each** with collection, filter, sort and limit; on a text, image or link inside it, **Show field**. A bound property shows the field name in place of its value.
- The canvas repeats bound rectangles and groups with real draft items, or three sample items while the collection is empty, so the design is never blank.
- When a page uses data and the project has no Backend part, **Repeat for each** offers to create one with the collection, as the composable projects flow describes.

## Delivery sequence

1. **Project roles.** Migration from the `client`-only grant role to Designer, Editor and Viewer, server permission checks for existing project operations, and choosing a role when sharing. Existing grants become Viewer.
2. **Collections and items.** Migration, kernel field schemas, the `Collections` service with authorization and audit, and integration tests. No UI.
3. **Studio data screens.** The Backend part screen, collections, items table and item form, with e2e tests.
4. **Bindings in pages.** Page document version 10, `resolveBindings`, the inspector's Data section and canvas rendering with real and sample items.
5. **Publishing data.** Renderer support, item pages, `release_items`, image copies, auto publish on item saves and release previews that use the release's items.
6. **Docs and hardening.** Architecture, security and operations docs, limits, and a browser journey from creating a collection to its published item page.

Each step is one pull request in a stack, and each leaves main deployable.

## Completion evidence

- Integration tests for each role: an Editor edits and publishes items but cannot change fields, pages or sharing; a Designer cannot change sharing; a Viewer reads published items but not drafts; another workspace's owner reads nothing; stale revisions are rejected.
- Unit tests: `resolveBindings` with filters, sorts, limits, removed fields and empty collections; renderer output for lists and item pages.
- Browser journey: create Posts, add two items, publish one, bind a list and an item page, publish the site, and check that only the published item appears at its address.
- A release keeps showing the items it rendered after they are edited or deleted.

## Risks

- **Static content goes stale** when auto publish is off. Studio says so when a published item changes and the site was not republished.
- **Large collections make publishing slow.** The 1,000-item limit and rendering only bound collections keep a publish within Worker limits; streaming the upload is the next step if it is not enough.
- **Binding UI complexity.** The Data section must stay as plain as the rest of the inspector. Filters start with one condition.
- **Runtime writes later.** The forms plan must not need these tables to change shape. Keeping draft and published values separate, with revisions, is meant to make that safe.

## Open questions

- Do item pages need their own SEO fields (title and description) in this slice, or do they use the page's?

## Status

Step 1, project roles, is implemented: migration `0020`, kernel permissions, server checks for existing project operations, and roles in sharing. Legacy `client` grants are still stored as `client` and read as Viewer; once step 1 is deployed, a follow-up migration converts them to `viewer` and removes `client` from the allowed roles. Step 2, collections and items, is implemented: migration `0021`, the kernel's field and value schemas, and the `Collections` service with role checks, revisions and audit. Deleting an image an item uses is not refused yet; step 5 decides how publishing treats it. Step 3, the Studio data screens, is implemented: the Data screen with collections, a table of items that the server searches, sorts and pages, in-place editing, bulk deletion, context menus, the collection dialog with presets and the item form docked beside the table, with a browser test. Steps 4 to 6 are replaced by the [page data plan](page-data.md); a first attempt at step 4 showed that bindings on elements were hard to follow and could not shape or share data.
