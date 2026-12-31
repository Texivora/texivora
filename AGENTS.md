# Project agent instructions

<!-- jfdevelops:start -->

## jfdevelops skills

Read each skill before the work it describes:

- [jf-coding-conventions](.agents/skills/jf-coding-conventions/SKILL.md): Apply jfdevelops coding conventions when implementing or reviewing JavaScript, TypeScript, or React code. Read before editing code; use the target project's toolchain and framework.
- [jf-docs](.agents/skills/jf-docs/SKILL.md): Orchestrate the analysis, planning, writing, editing, migration, and review of user-facing library documentation in jfdevelops projects, including guides, installation and quick-start pages, versioned docs, and docs for a new major. Read before any docs change, even when the request only says to document a feature, update a guide, or fix a link.
- [jf-docs-analyze](.agents/skills/jf-docs-analyze/SKILL.md): Analyze a library before documenting it in jfdevelops projects, covering its public API, mental model, TypeScript inference, runtime behavior, and extension points, from source at the target version. Use for the analyze stage of jf-docs work. Does not write pages.
- [jf-docs-plan](.agents/skills/jf-docs-plan/SKILL.md): Plan library documentation in jfdevelops projects by choosing each page's kind (tutorial, how-to guide, explanation, or reference), ordering the learning path, and mapping every public export to a page. Use for the plan stage of jf-docs work. Does not write pages.
- [jf-docs-review](.agents/skills/jf-docs-review/SKILL.md): Independently review user-facing library documentation in jfdevelops projects for technical correctness, documentation quality, and standards compliance, checked against source at the target version. Use for the review stage of jf-docs work or when asked to audit docs. Reports findings by default and edits only in fix mode.
- [jf-docs-standards](.agents/skills/jf-docs-standards/SKILL.md): Shared rules for user-facing library documentation in jfdevelops projects, covering docs layout, versioned directories, new-major rollover, frontmatter, headings, code and install fences, links, and docs checks. Read before any documentation work, usually through jf-docs.
- [jf-docs-write](.agents/skills/jf-docs-write/SKILL.md): Write and update user-facing library documentation in jfdevelops projects so developers understand and can use the library, with separate guidance for tutorials, how-to guides, explanations, and reference pages, and type-safe examples. Use for the write stage of jf-docs work and for fixing confirmed review findings.
- [jf-git](.agents/skills/jf-git/SKILL.md): Follow repository Git conventions before initializing history, naming or switching branches, staging changes, writing commits, or creating and updating pull requests.
- [jf-naming-conventions](.agents/skills/jf-naming-conventions/SKILL.md): Choose names for files, directories, packages, functions, types, and public APIs in jfdevelops projects. Read before adding or renaming these elements.

<!-- jfdevelops:end -->

---

# Coding agent instructions

Read README.md, docs/roadmap.md, docs/decisions.md and the relevant subsystem document before coding. Inspect actual repository conventions, package scripts and tests before editing. Treat agreed product requirements as constraints; proposed APIs and infrastructure choices are not settled implementation facts.

## Non-negotiable engineering rules

- Use template literals for string interpolation instead of string concatenation with +; enforce this in lint checks.

- Shared UI must favor composition. Expose structural primitives with children, className and native element props so callers control content, placement and markup. Do not hardcode page titles, descriptions, actions or other presentation regions behind content/configuration props; compose them with components such as PageHeader, PageTitle and PageActions. Feature components may accept the domain data and callbacks they need.
- Define recurring resource-page structure once in React Layout's shared renderer. Use schema-backed options and props.include for page configuration, and props.custom for runtime data/state. Keep action content as composable React nodes. Use generated pages for the standard structure; reserve makeComposable for a page that actually rearranges or replaces semantic regions instead of repeating the shared template.
- Prefer shadcn context menus for useful contextual actions on resource items, rows, cards and similar interactive surfaces. Keep important actions discoverable, support keyboard interaction, and use Link elements for navigation actions, including menu items.
- Never add a prop that only forwards a hook's unchanged value. A component reads route params, search, loader data, queries and context through its own hooks, such as a module-level `getRouteApi('/_studio/projects/$projectId')` and `.useParams()`. Keep a prop only when callers pass different or derived values, such as a split pane's page or a flyout's hovered project.
- A dialog ends with at most two buttons: one to leave it and one that does what its title says. Anything else, such as opening a page, is a link in its text or belongs elsewhere.
- While a page loads, show the page itself, one to one: skeletons with the size, place and number of what they stand for, so that nothing moves when it arrives. Everything static stays as it is, such as titles, labels, buttons and close links. Disable a control only when it acts on what is still loading; the others keep working. Never show a spinner, a "Loading" text or an empty pane instead of a page. Build a page and its skeleton from the same layout components, and keep both in step when one changes. Give each part that loads later its own skeletons in the same way.
- Give notices, statuses and labels the color of what they mean: `success`, `info`, `warning` or `destructive`, through the variants of Alert, Badge and toasts. Never use a color of Tailwind's own for that.
- Always use a Zod schema for route validateSearch. Define the schema in its own named variable and pass it to validateSearch; infer search types from the schema instead of writing manual parsing callbacks or duplicate type annotations.

- Give pages and resources dedicated routes, with workspace/application identity in path parameters. Use validated URL search parameters for within-page view state such as filters, sorting, pagination and open editors or panels; do not encode page or resource identity in search parameters. Derive rendered state from the URL rather than mirroring it in component state, and support refresh and browser Back/Forward. Keep unsaved form drafts, passwords, secrets, validation errors and pending-operation status out of search parameters. URL values never grant authorization.

- Never bypass server-side authorization, scope isolation or capability grants. Derive trusted scope from authenticated context, not client input. Test cross-tenant denial.
- Keep business features out of the kernel. First-party plugins use the same documented standalone SDK and publishing/install contracts as third-party plugins. No private platform imports or special-case client code. The one exception, for now: our own plugins may import `@texivora/ui`, until the UI plugins in `plugins/ui` replace it. We define our own plugins with `defineFeaturePlugin` or `defineUiPlugin` of `@texivora/define-plugin`, and UI plugins that are React components with `defineUiPlugin` of `@texivora/define-plugin/react`. Both are made from one base with what all of our plugins have, such as Texivora as the `author`: add what they share there. When others made what a plugin brings, such as icons, `author` names them for that part.
- Register operations once through typed capability contracts; UI, API, AI and workflows reuse them. Exposure is explicit, not automatic for sensitive operations.
- Keep AI optional. No provider keys or secrets in browser bundles, model context or logs.
- Published plugin artifacts are immutable; resolve and pin releases. Never silently upgrade installations. Keep changelogs and compatibility metadata.
- Defaults are first-class; user configuration is separate, scoped, validated, versioned and inspectable. Dynamic contributions must have stable IDs. Visibility is not authorization.
- Audit mutations and sensitive operations; correlate execution IDs and traces. Do not log raw secrets or sensitive payloads.
- Treat config rollback separately from data migrations and external side effects. Use idempotency and transactional outbox where appropriate.
- Do not execute arbitrary customer code in the trusted runtime. Do not claim isolation, compliance or compatibility without tests.

## Testing

Many tests are a sign that something is wrong. Each one costs time on every change, so it has to protect something worth that.

- Add a test only for real logic, or for something that breaks easily or has broken before. A change that has neither needs no new test.
- Always keep tests for permissions and keeping customers apart, saving and conflicts, publishing, and database changes.
- Do not test that something merely renders, how it looks or moves, or what a library or the type checker already guarantees.
- Test each rule once, at the cheapest level that catches it: a unit test for logic, an integration test for access and saved data. Browser tests are only for a few key journeys that cross the screen, the server and a reload.
- Extend or replace an existing test before adding one beside it, and keep a browser test to the steps its title names.
- When a change makes a test pointless, delete it in the same pull request, with the helpers only it used.

## Workflow

Lay route files out in nested folders, one folder per path segment, never flat dot-separated names: `_studio/projects/$projectId/apps/$partId/index.tsx`, not `_studio/projects/$projectId.apps.$partId.index.tsx`. A route with children keeps its own file as `route.tsx` in its folder, such as `_studio/projects/$projectId/route.tsx`. Keep each route's primary page component inline in its route file; do not extract it behind a thin route wrapper or a redundant `page.tsx` folder. The one exception is a page rendered through a React Layout resource config: the config needs the page as its default state, so it lives in a lazily loaded module beside the route's layout, such as `$projectId/-panes/assets.tsx` or `workspaces/-utils/routing/`, and the route file only spreads the renderer. Colocate shared layouts with their route family, such as `src/routes/_auth/-layout.tsx` beside `login.tsx` and `signup.tsx`. Reserve `-components/` and `-utils/` for actual supporting components and utilities at the nearest owning route; their prefix excludes them from TanStack Router discovery. Keep genuinely shared UI in `packages/ui` and cross-route server services at their shared scope. Follow `jf-coding-conventions` for this distinction.

1. Start from **Continue here** in plans/README.md, which names the active plan and its next pull request. Without one, select the smallest unfinished milestone from docs/roadmap.md. Identify how to tell that it works, and affected decisions.
2. Implement a vertical slice with migrations, authorization, UI/API, and the tests that [Testing](#testing) asks for. Avoid speculative abstractions and unnecessary packages.
3. Run repository lint, typecheck, unit/integration tests and relevant browser tests. Record failures and what was not run; never claim unverified success. A new browser spec for a feature with its own files claims them in `tests/e2e/coverage.mjs`, for every spec that exercises them, so changes to them run only those specs.
4. Update relevant docs and decision register, including compatibility and migration implications. Update the plan's Status section and plans/README.md, moving **Continue here** to the next pull request, so the next agent can continue without other context. Use release changesets for published packages.
5. Report changed files, test results, blockers and next slice. Do not deploy, publish, migrate production or change client repositories without authorization.
6. Add screenshots to every pull request that changes something a person can see, under a Screenshots heading in its description, one image per step a reviewer would try. Follow `.github/pull_request_template.md`.
   - Capture them with Playwright through `pnpm test:e2e`, from a throwaway spec beside the change's browser test, at a 1440×900 viewport. Delete the spec afterwards, and never commit screenshots to the source tree.
   - Push the images to the `pr-screenshots` branch, in a folder named after the pull request number. That branch shares no history with `main` and is never merged or deleted. Add a commit to it rather than rewriting it.
   - Embed each image as `https://github.com/Texivora/texivora/blob/pr-screenshots/<number>/<file>.png?raw=true`, with alt text that says what it shows.
   - Replace the screenshots when a later push changes what they show. A pull request with nothing visible says so under the heading instead.
