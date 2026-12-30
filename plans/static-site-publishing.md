# Static site publishing plan

This is the implementation plan for the next builder slice: publishing a project's pages to a public URL. Today, page documents only render inside Studio, so nothing built in the editor can be shared. Publishing is also the first build target. It defines what a build is, where its output lives and how a live version is pinned. SDK `targets` and later outputs such as browser extensions will reuse that model.

## Goal

An owner of an Application or Static site project clicks Publish. Every page's current saved revision is rendered to static HTML and CSS, and a public URL serves it. The owner can republish, unpublish and see which release is live. Drafts never become public, and no customer code runs.

Texivora is a builder first. A release is the build output, and the owner chooses how to deliver it: Texivora hosts it, or they take it to their own hosting. Both are supported. This slice builds Texivora hosting and a downloadable export. Deploying into the owner's own Cloudflare account follows as its own slice.

## Scope

- Page URL slugs, with Home at `/`. Page click actions become links between published pages.
- One public site slug per project, chosen by the owner and unique across the platform.
- A publish operation that creates an immutable release: the exact page revisions it contains, plus its build output, audit and the actor.
- A shared, framework-free renderer that turns a version 3 page document into HTML and CSS. Studio's preview and the publisher both use it.
- A public sites Worker that serves only published output.
- Studio controls: Publish, live status and URL, unpublish, and a short release list.
- Per-page title and description, a favicon from the project icon, a 404 page and a strict content security policy.
- Narrow screens scale the fixed-width page down to fit. Real responsive breakpoints are the following slice.

## Out of scope

Deploying to the owner's own Cloudflare account (its own slice, below), custom domains for either delivery path, images and uploads, forms, analytics, scheduled publishing, publishing CMS or API projects, and SDK targets. Each is a later slice. Rollback becomes small once releases are immutable, so it could follow directly.

## Decisions

These were confirmed on 2026-12-08.

1. **Domain:** serve sites from wildcard subdomains of `texivora.app`, as `<slug>.texivora.app`, not under `texivora.com`. `texivora.app` is a separate registrable domain, so customer pages never share cookies or origin with Studio or the marketing site. The cost is a wildcard route on the sites Worker.
2. **When to render:** render at publish time and store the files. Requests then read stored output without rendering anything. This is the build-target model, it makes a release immutable and inspectable, and it keeps the public Worker trivial. Rendering per request would be simpler at first, but every request would run the renderer, and it doesn't set up targets.
3. **Storage:** the release record and page list live in D1. Rendered files live in a new R2 bucket under `sites/<projectId>/<releaseId>/`. The live release is a pointer on the project, so publish and unpublish swap one row atomically.
4. **Who can publish:** workspace owners only, like page editing. Client grants still never expose drafts.
5. **Delivery is the owner's choice (confirmed 2026-12-09):** Texivora hosting and bring-your-own hosting are both supported, and custom domains will come to both later. Bring-your-own starts as an export of a release and then gains deployment into the owner's own Cloudflare account through a connected API token. Credentials for that are workspace secrets: they are encrypted at rest, used only server-side and never returned to the browser or written to logs. Texivora hosting stays available for owners who don't want their own accounts.

## Design

### Data

Additive migration `0009`:

- `project_pages.slug`: lowercase URL path segment, unique per project among non-deleted pages. Home stays at `/` and keeps a null slug. There is no SQL backfill: the first publish that includes a page derives its slug from its name, with `-2`, `-3` suffixes for collisions, and pins it, so later renames never break a published URL.
- `applications.site_slug`: nullable and globally unique. Set on first publish and changeable by publishing with a new slug. Reserved names such as `www`, `api` and `studio` are refused.
- `applications.live_release_id`: nullable. Null means unpublished.
- `project_releases`: id, project, release number, actor, created time, renderer version and output size, plus a JSON list of `{ pageId, revision, slug }`. Insert only. The release number is unique per project and is computed inside the insert, so two concurrent publishes cannot share one.

### Renderer

- Move the document-to-markup logic out of `canvas/element.tsx` into a new package, `packages/page-renderer`. It depends on the kernel only.
  - It outputs element structure and a deterministic stylesheet.
  - Styles become class rules in one CSS file instead of inline styles, so the CSP can forbid inline styles.
- Studio's preview renders the same structure through a thin React adapter. Editor concerns such as dragging, selection and resize handles stay in Studio.
- The publisher calls a pure `renderSite(release)` function. It returns `{ path, contentType, body }[]`: one HTML file per page, `site.css`, `404.html` and the favicon.
- Page actions become relative links. URL actions keep their validated `href`. `#name` sections use the same anchor rules as Studio preview.
- Text is HTML-escaped. Only whitelisted appearance values reach CSS, and every value has already passed kernel validation.
- A renderer version is stored on each release, so later renderer changes never silently alter a live site.

### Publish operation

- `project.publish` derives the actor from the session. It checks ownership and the project profile, and refuses if any page has an action targeting a deleted page. It does not take a configuration revision: a release snapshots saved page revisions, so it never conflicts with configuration edits. The commit guard re-checks ownership and that no other project took the slug in the meantime.
- It reads each page's latest saved revision, never drafts, renders, and uploads the files to R2.
- One D1 batch then inserts the release, moves `live_release_id` and writes a correlated `project.published` audit event. If the batch fails, the uploaded files are orphans. They are never served, and a cleanup job can delete them later.
- `project.unpublish` clears the pointer with a `project.unpublished` audit event. Output stays in R2 for the release history.
- `project_releases.list` returns the site slug, the live release and the last ten releases' metadata for the Studio panel.
- The `SITES` R2 binding is optional. Without it, publishing fails with a configuration error, so the code can deploy before an operator creates the bucket.

### Sites Worker

- New app `apps/sites`, deployed separately from Studio, with read-only bindings to D1 and the sites bucket.
- It resolves the host to `site_slug`, then `live_release_id`, then the R2 object for the path. Unknown sites and pages return the release's 404 page or a platform 404.
- Headers:
  - a strict content security policy with no scripts;
  - `nosniff` and a strict referrer policy;
  - caching keyed by release id, so a new publish takes effect immediately.
- No session, cookies or Studio API access.

### Studio

- A Publish control in the project header shows the state (not published, live, or live with unsaved or unpublished changes) and the public URL.
- The first publish asks for the site slug.
- A releases panel shows the last ten releases with time, actor and page count.
- The page inspector gets a URL slug field and an SEO title and description.

## Delivery sequence

Each step is one reviewable commit with its own changeset, tests and docs.

1. **Renderer package:** extract `packages/page-renderer` and switch Studio preview to it with no visible change. Snapshot tests cover each element type, appearance option and action. Existing browser tests prove the preview is unchanged.
2. **Data and operations:** migration `0009`, then publish, unpublish and list. Integration tests cover:
   - uploaded files, page links by slug, pinned slugs and release numbering;
   - taken, reserved and missing site slugs;
   - ownership and profile checks, unpublishing, and a missing bucket.
3. **Sites Worker:** host and path resolution, headers, 404s and caching. Miniflare tests cover cross-site isolation, unpublished sites and a release swap.
4. **Studio UI:** the Publish control, slug prompt, releases panel and page slug and SEO fields. A browser test publishes, opens the public URL, follows a page link, edits and republishes, then unpublishes.
5. **Export:** `project_release.export` streams a release's stored files as a zip for the owner to host anywhere, with a short README covering static hosting requirements. A Download control joins the releases panel. Integration tests cover authorization, unpublished and older releases, and that the zip matches the stored output byte for byte.
6. **Docs:** architecture, roadmap, decisions, operations (domain, bucket and deploy steps) and security (content isolation, CSP and export).

After this plan, a separate slice deploys releases into the owner's own Cloudflare account: connecting an API token as an encrypted workspace secret, deploying a release as Workers static assets, and tracking that deployment alongside Texivora hosting. Custom domains for both delivery paths follow it.

## Completion evidence

Run formatting, lint, typecheck, unit, integration and browser tests, and the changeset check. Show a published two-page site working end to end locally. Record the production prerequisites as operator steps, not as done:
- the domain and wildcard route;
- the R2 bucket;
- migration `0009`.

## Risks

- **Pixel layout on phones:** fixed-position pages only scale down. Text can become small, so breakpoints should follow immediately.
- **Slug collisions:** page slugs get deterministic suffixes. A taken site slug returns a clear `site_slug_taken` error. One that a site had before counts as taken for all others.
- **Orphaned R2 output:** a failed batch after upload leaves unreferenced files. They are harmless but need a cleanup job before storage grows.
- **Renderer drift:** if preview and the published site ever diverge, owners lose trust. The shared package and snapshot tests are the guard.

## Status

Step 1 is implemented. `packages/page-renderer` holds the shared styles, content height, section anchors and `renderPage`, and Studio's canvas uses its styles. Studio keeps its own React markup for editing, so the static renderer and the canvas share style rules but not markup; snapshot tests cover the static output.

Step 2 is implemented. Migration `0009` adds the slug columns, the live release pointer and `project_releases`. `renderSite` writes each page to `index.html` or `<slug>/index.html`, a stylesheet per page under `_site/`, and `404.html`. The backend exposes `project.publish`, `project.unpublish` and `project_releases.list`. Releases are stored under `sites/<projectId>/<releaseId>/` in the `SITES` bucket, which is bound locally only; production and alpha need an operator to create the bucket. Editing a page slug directly is deferred to step 4.

Step 3 is implemented. `apps/sites` resolves the host to a site slug, then the live release, then the stored file. It also covers 404s, headers and ETag revalidation. Miniflare tests cover cross-site isolation, unpublished, unsupported and deleted-workspace sites, unsafe paths and a release swap. CI deploys it after Studio, applying its D1 migrations first and checking that it answers; [operations](../docs/operations.md#published-sites) has the setup. The release key layout moved to the kernel so Studio and the Worker share it.

Step 4 is split in two. Step 4a is implemented: owners of an Application or Static site project open Publish from the project header (`panel=publish` in the URL). The dialog asks for the site address on the first publish, prefilled from the project name, then shows the public URL, whether saved pages differ from the live release, Publish changes and Unpublish, and the last ten releases with number, actor, page count, time and the live one marked. `project_releases.list` now returns each release's actor name and page revisions for that comparison. Studio builds the public URL from its `SITES_URL` variable, so an environment without one says publishing is unavailable. The browser test harness now runs the sites Worker against Studio's test data; a browser test publishes, opens the public URL, edits and republishes, then unpublishes. Step 4b is implemented. With the page itself selected, the inspector shows a Search and sharing section with:
- **Page URL:** the page's slug. It is hidden for the home page, which is served at the site's root.
- **Search title and Search description:** overrides for the page's title and description.

The fields are part of the page draft and are saved with the page. Migration `0010` stores the title and description on each page revision, so a release uses the saved values and drafts never leak. The slug stays on the page. Saving checks it with the kernel's `pageSlug` and rejects a slug another page of the project uses (`page_slug_taken`). An empty slug clears it, so the next publish derives one from the page name. The browser test now publishes two pages, checks the title and description, follows the home page's link to `/team/`, then edits, republishes and unpublishes.

After step 4b, auto publish was added. While a site is live and auto publish is on, each page save publishes it again. Migration `0011` adds `applications.auto_publish`, and the first save of a never-published project opens the dialog with auto publish on.

Step 5 is implemented. Each release in the dialog has a Download button. `GET /api/projects/<projectId>/releases/<releaseId>/export` (operation `project_release.export`) returns the release's stored files as a zip, plus a README on static hosting. Only owners can export, and only releases of their own project; older and unpublished releases export too. The zip is built in memory with `fflate`, which is fine for today's HTML-only releases but will need streaming once releases carry large assets. Integration tests compare every file in the zip with the stored object byte for byte, and the publishing browser test downloads a release.

Step 6 is implemented. [Operations](../docs/operations.md#published-sites) has the production setup steps, retention, recovery and logs, and [security](../docs/security.md#published-sites) covers content isolation, the content security policy and export. Production publishing is on: those steps were done, and Studio's production configuration has the `SITES` binding and `SITES_URL`.

Rollback followed as a small slice. Owners make any release live again (`project_release.restore`, which also turns auto publish off), every release is served at `<slug>-v<n>` while its site is published, and Studio has a releases page with a read-only, sandboxed preview of each release (`project_release.read`). Publish links to it.
