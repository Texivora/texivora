# Static site publishing plan

This is the implementation plan for the next builder slice: publishing a project's pages to a public URL. Today, page documents only render inside Studio, so nothing built in the editor can be shared. Publishing is also the first build target. It defines what a build is, where its output lives and how a live version is pinned. SDK `targets` and later outputs such as browser extensions will reuse that model.

## Goal

An owner of an Application or Static site project clicks Publish. Every page's current saved revision is rendered to static HTML and CSS, and a public URL serves it. The owner can republish, unpublish and see which release is live. Drafts never become public, and no customer code runs.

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

Custom domains, images and uploads, forms, analytics, scheduled publishing, rollback to an older release, publishing CMS or API projects, and SDK targets. Each is a later slice. Rollback becomes small once releases are immutable, so it could follow directly.

## Decisions

These are recommendations to confirm before implementation starts.

1. **Domain:** serve sites from wildcard subdomains of a separate registrable domain, `<slug>.<sites domain>`, such as `texivora.site`, not under `texivora.com`. Customer pages then never share cookies or origin with Studio or the marketing site. The cost is registering a domain and adding a wildcard route to the Worker.
2. **When to render:** render at publish time and store the files. Requests then read stored output without rendering anything. This is the build-target model, it makes a release immutable and inspectable, and it keeps the public Worker trivial. Rendering per request would be simpler at first, but every request would run the renderer, and it doesn't set up targets.
3. **Storage:** the release record and page list live in D1. Rendered files live in a new R2 bucket under `sites/<projectId>/<releaseId>/`. The live release is a pointer on the project, so publish and unpublish swap one row atomically.
4. **Who can publish:** workspace owners only, like page editing. Client grants still never expose drafts.

## Design

### Data

Additive migration `0009`:

- `project_pages.slug`: lowercase URL path segment, unique per project among non-deleted pages. Home stays at `/` with an empty slug. Existing pages are backfilled from their names, with suffixes for collisions.
- `applications.site_slug`: nullable and globally unique. Set on first publish and changeable later.
- `applications.live_release_id`: nullable. Null means unpublished.
- `project_releases`: id, project, release number, actor, created time, renderer version, page count and output size, plus a JSON list of `{ pageId, revision, slug }`. Insert only.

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

- `project.publish` derives the actor from the session. It checks ownership, the project profile and the expected configuration revision, and refuses if any page has an action targeting a deleted page.
- It reads each page's latest saved revision, never drafts, renders, and uploads the files to R2.
- One D1 batch then inserts the release, moves `live_release_id` and writes a correlated `project.published` audit event. If the batch fails, the uploaded files are orphans. They are never served, and a cleanup job can delete them later.
- `project.unpublish` clears the pointer with a `project.unpublished` audit event. Output stays in R2 for the release history.
- `project.releases.list` returns release metadata for the Studio panel.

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
2. **Data and operations:** migration `0009` with the slug backfill, then publish, unpublish and list. Integration tests cover:
   - ownership and profile checks, stale configuration revisions and dead page links;
   - atomic audit failure, and drafts never appearing in a release.
3. **Sites Worker:** host and path resolution, headers, 404s and caching. Miniflare tests cover cross-site isolation, unpublished sites and a release swap.
4. **Studio UI:** the Publish control, slug prompt, releases panel and page slug and SEO fields. A browser test publishes, opens the public URL, follows a page link, edits and republishes, then unpublishes.
5. **Docs:** architecture, roadmap, decisions, operations (domain, bucket and deploy steps) and security (content isolation and CSP).

## Completion evidence

Run formatting, lint, typecheck, unit, integration and browser tests, and the changeset check. Show a published two-page site working end to end locally. Record the production prerequisites as operator steps, not as done:
- the domain and wildcard route;
- the R2 bucket;
- migration `0009`.

## Risks

- **Pixel layout on phones:** fixed-position pages only scale down. Text can become small, so breakpoints should follow immediately.
- **Slug collisions:** backfill and renames need deterministic suffixes and a clear validation message.
- **Orphaned R2 output:** a failed batch after upload leaves unreferenced files. They are harmless but need a cleanup job before storage grows.
- **Renderer drift:** if preview and the published site ever diverge, owners lose trust. The shared package and snapshot tests are the guard.

## Status

Step 1 is implemented. `packages/page-renderer` holds the shared styles, content height, section anchors and `renderPage`, and Studio's canvas uses its styles. Studio keeps its own React markup for editing, so the static renderer and the canvas share style rules but not markup; snapshot tests cover the static output. Steps 2–5 are not started, and the three decisions above are still unconfirmed.
