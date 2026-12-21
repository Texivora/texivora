# Composable projects plan

This plan replaces fixed project types with projects that gain parts over time: a web app, a backend, a mobile app, a browser extension and, later, content. Web and mobile versions of a product often differ in more than layout. They can have different navigation, different screens and features that exist on only one side. Size-class overrides in the [platform-neutral documents plan](platform-neutral-documents.md) deliberately can't change content, so a project needs separate UI variants that share one backend, theme and security boundary.

The main requirement is that this never feels complicated. Nobody is asked about structure up front. Each concept appears only when the user reaches for it.

## The flow this must support

A user builds a todo app:

1. **Create a project.** They name it and pick a starting point. They start designing web pages straight away. Nothing mentions apps, parts or targets.
2. **Store data.** They drop a list onto a page, or set a button to save a todo. With no backend yet, Studio offers to create one: "Create a Todos collection to store this?" An **Add to project → Backend** entry also exists.
3. **Use the data.** The backend belongs to the project, so every app in it can use it. There is no linking step. The user binds elements instead: this list shows Todos, this button creates one.
4. **Publish the web app.** They click Publish, choose a URL, and later add a custom domain.
5. **Add an iPhone app.** **Add to project → Mobile app** asks one question: start from the Web app, from blank or from a template. Starting from the Web app copies its pages, adapts them for phones and keeps their data bindings, so the backend is already connected.
6. **Run it on a phone.** They scan a QR code to preview the app on their phone without an Apple account. Accounts, signing and App Store submission appear only at **Build for iPhone**.

## Concepts

| Level       | What it is                                      | Owns                                                                                  |
| ----------- | ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Project** | One customer product, and the security boundary | Identity, members and grants, audit, backend, theme, components, plugin installations |
| **Part**    | Something the project contains                  | A web app, mobile app, extension, backend or, later, content                          |
| **Target**  | A platform output of an app part                | Platform settings and releases                                                        |

App parts are the UI variants. Each has:
- its own pages;
- its navigation structure: top navigation, tab bar or stack;
- an entry page;
- a base size class: desktop-first for web, phone-first for mobile. This settles the open base question from the format plan per app rather than per page.

Targets belong to app parts:
- Web → static site, later an installable web app (PWA);
- Mobile → iOS and Android;
- Extension → Chrome and Firefox.

iOS and Android share one mobile app because their UI is almost always the same. Putting pages on targets directly would force two identical page sets.

## Proposed decisions

All six were confirmed on 2026-12-10.

1. **Parts replace project types.** Application, Static site, CMS and API stop being stored profiles and become starting points in creation. This supersedes the type-change design from the 2026-12-07 projects foundation decision. Removing a part is a soft, audited archive that keeps its data, as a type downgrade does today.
2. **Names.** Parts are called _Web app_, _Mobile app_, _Extension_, _Backend_ and _Content_. The _Application_ starting point becomes _Web app with backend_, so "app" has one meaning. "Surface" stays reserved for its existing meaning in [product](../docs/product.md).
3. **One backend per project.** That keeps data automatically available to every app. More backends or external APIs can come later through the existing connections model.
4. **Pages are copied, not linked, between apps.** Copying the Web app into a Mobile app duplicates pages so they can diverge. Shared content belongs in reusable components and theme tokens, which stay linked.
5. **Project-level authorization stays.** Parts don't get separate grants at first. A member's access to a project covers its parts, and client grants still never expose drafts.
6. **Single-part projects look like today.** The project sidebar shows parts only once a project has more than one. A project with just a web app shows its pages, as now.

## Design

### Creation

Creation keeps the workspace step and the details step. The type step becomes a starting-point step:

| Starting point       | Initial parts          |
| -------------------- | ---------------------- |
| Website              | Web app                |
| Web app with backend | Web app and Backend    |
| Mobile app           | Mobile app and Backend |
| Backend only         | Backend                |
| Blank                | Web app                |

The details step keeps today's name and description fields. Templates can later add example pages, collections and bindings to any starting point. The question is what you want to build first, not how the project is structured. Everything can be added later.

### Add to project

A single **Add to project** action in the project sidebar and the command menu offers the parts the project doesn't have yet:
- Backend;
- Mobile app;
- Extension;
- another Web app, for cases such as a separate admin site;
- Content, when it exists.

Adding a mobile app or extension asks only where to start: an existing app, blank or a template.

Studio also offers parts from context, never by blocking. Binding data with no backend offers to create one. Choosing **Run on phone** in a web-only project offers to add a mobile app.

### Project sidebar

```
Todo app
├─ Web          pages, navigation, publish
├─ Mobile       pages, navigation, build for iPhone and Android
├─ Backend      collections, actions
└─ Settings
+ Add to project
```

The tree appears only with more than one part. The header's page selector, canvas views and Publish control act on the selected app.

### Copying an app

Copying the Web app into a new Mobile app:

1. Copies each page, giving copied elements new IDs and keeping the hierarchy, as duplicating does today.
2. Makes each page's resolved `compact` layout its new base and keeps `medium` and `expanded` differences as overrides. Phone adjustments already made on the web pages carry over.
3. Translates navigation: top navigation becomes a bottom tab bar using the same pages in the same order.
4. Keeps data bindings, theme token references and component instances pointing at the same project resources.
5. Remaps page actions to the copied pages.

A conversion report lists anything that didn't carry over, such as web-only capabilities. This needs the version 4 format and size-class overrides, so it comes after format slices 1 and 4.

### Device preview

A Studio preview app for iOS and Android opens any authorized mobile app by QR code, like Expo Go. It renders draft documents at runtime through the native translator, so previewing needs no Apple or Google developer account. Store builds, signing and submission are a separate target flow, planned with the native target.

### Delivery and updates

Texivora builds; the owner decides how to deliver, as with web publishing. Each target offers two levels:

1. **Export:** web releases as static files, mobile apps as an Expo project the owner builds, and extensions as store-ready zips.
2. **Deliver from Texivora into the owner's accounts:** the owner connects their own Cloudflare account, App Store Connect API key or Google Play service account as encrypted workspace secrets. Texivora then deploys or submits on their behalf, but everything lands in accounts they own.

Texivora hosting remains an option for web and for over-the-air updates.

Updates come in three kinds:
- **Web:** a new release replaces the old one.
- **Native changes:** new native modules, permissions and SDK upgrades always need a new store build and review, whoever publishes.
- **Content and UI changes:** these ship over the air using the open Expo updates protocol. The update server can be the owner's Expo account, a Worker and R2 bucket that Texivora deploys into the owner's Cloudflare account, or a channel Texivora hosts.

The backend follows the same choice. It is either hosted by Texivora or generated as a Worker and D1 database deployed into the owner's account. Every app and update channel points at it.

### Data and storage

Additive migrations:

- `project_parts`:
  - id, project, kind (`web`, `mobile`, `extension`, `backend`, `content`) and name;
  - app settings as JSON: base size class, navigation and entry page;
  - an archived time, revision, and created and updated times.
- `project_pages.part_id`: every page belongs to one app part.
- `part_targets`:
  - id, part, platform (`site`, `pwa`, `ios`, `android`, `chrome`, `firefox`);
  - target settings as JSON, and a revision;
  - for `site` targets, a globally unique site slug and the live release.
- Releases reference a target instead of a project, and release numbers count per target.
- Page slugs are unique per app part, not per project, so a second web app or a copied app can have its own `/about`. Slice 1 moves the unique index even though only one web app exists then.

Backfill for existing projects:

- `application` → Web app and Backend;
- `static-site` → Web app;
- `cms` → Web app and Content;
- `api` → Web app and Backend.

Every project gets a Web app because every project already has a Home page (migration `0007` inserted one for each, CMS and API included). For CMS and API projects that app stays hidden until the owner adds pages, so they look unchanged. Content and Backend are still shells, so no content moves for them.
- Existing pages join the project's default Web app.
- The Home page keeps the project ID as its page ID.
- Publishing's `site_slug` and live release move from the project to the Web app's `site` target, and the sites Worker resolves a host to that target. Release files keep their bucket keys, so nothing in R2 moves.
- The `project_starter_page` trigger is rewritten in the SQL migration to insert the default Web app and its Home page together. Drizzle snapshots do not record triggers, so this is written by hand.

The type column and its configuration revision stay readable during rollout, and are dropped only after a release has run on parts alone.

### Routes

Pages move to `/projects/$projectId/apps/$partId/pages/$pageId`. A backend lives at `/projects/$projectId/backend`. Old page URLs redirect to the default Web app, as legacy application links redirect today. Part identity is in the path, and view state stays in validated search parameters.

### Operations and audit

- `part.add`, `part.update` and `part.archive` follow the existing pattern: actor from the session, workspace ownership, the expected revision and a correlated audit event in one D1 batch.
- `part.copy` creates the new app and its copied pages in one batch. Copied pages keep their slugs, which are unique per app; a copy has no site target until the owner adds one, so it is never published at the original's address.
- Every check that reads the stored type moves to the parts a project has, before the type column is dropped: page operations ask for an app part, publishing for a `site` target, and Notes for a Backend part. A website that adds a Backend can then use Notes, and a mobile-only project can still edit its pages.
- Page operations check that the page's part belongs to the project and is not archived. Cross-project and cross-part access tests sit alongside the existing sibling-project denial tests.

## Delivery sequence

Each slice is one stacked pull request with its own changeset, tests and docs.

1. **Parts foundation.** The tables, the backfill, part-scoped page routes with redirects, and releases on targets. There is no visible change for single-part projects. This comes before format slice 2, because the editor's routes and page scope change here. Implemented in migration `0015`; see the decision register entry of 2026-12-11 for where it differs from this plan.
2. **Creation and Add to project.** The starting-point step, the Add to project action, the project sidebar tree and archiving parts. Adding a Backend part creates an empty shell until data binding exists. Split in two pull requests: the first replaces project types with starting points, adds the part operations and moves publishing and releases to the Web app (see the decision register entry of 2026-12-11); the second adds the Add to project, sidebar tree and archive interface (see the decision register entry of 2026-12-12). Asking where a Mobile app or Extension starts waits for slice 3; until then they start blank.
3. **Copying an app.** Copying a web app into a mobile app, with the conversion report. This needs format slices 1 and 4. Implemented: Add to project offers **Start from** Blank or a copy of any open app, and `part.copy` copies its pages as **Copying an app** describes. Two differences from the design: elements keep their IDs, which are unique per page, so section links and overrides need no remapping; and navigation is not translated yet, because apps have no navigation settings. Templates wait for a template library.

Data binding, the backend editor, device preview and native store builds each need their own plan. Data binding moves earlier on the roadmap, because steps 2 and 3 of the flow depend on it.

## Status

Slices 1 to 3 are done; their differences from this plan are in the decision register entries of 2026-12-11, 2026-12-12 and 2026-12-14. The Backend part holds collections, as the [data binding plan](data-binding.md) describes. Device preview, native store builds, delivery into the owner's own accounts and the Content part are not started, and each needs its own plan.

## Relation to other plans

- **Publishing:** the [static site publishing plan](static-site-publishing.md) continues on the project. Slice 1 here moves its slug and live release to the Web app's `site` target with a copying migration.
- **Format:** the [platform-neutral documents plan](platform-neutral-documents.md) keeps its slices. Its base size class becomes an app setting, and slice 3 here depends on its slices 1 and 4.

Order:
1. finish publishing;
2. format slice 1;
3. parts slice 1;
4. format slice 2;
5. parts slice 2;
6. format slices 3 and 4;
7. parts slice 3.

## Risks

- **Concept creep:** every part adds UI. Progressive disclosure is the guard: single-part projects must look and behave as they do today, and browser tests should assert that.
- **Migration of types:** the backfill touches every project row and moves publishing fields. It must be additive, keep the old columns until verified, and be tested against each existing type.
- **Divergent copies:** copied pages drift apart by design. Users who expect live sync need components, so components should follow soon after copying.
- **Backend before binding:** until data binding exists, a Backend part has nothing to show. Slice 2 should present it as coming soon rather than as an empty editor.
