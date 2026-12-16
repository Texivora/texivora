# Page data plan

This plan replaces steps 4 to 6 of the [data binding plan](data-binding.md). Steps 1 to 3 stand: project roles, collections and items, and the Data screen.

A first attempt at step 4 put a repeat and field bindings straight on elements. It worked, but it was hard to follow and could only show one collection's items in one place. This plan builds data into pages through variables instead, so any data can be shaped, shared and shown anywhere. It also does three more things:
- It separates the data builders design with from the data live sites show.
- It gives pages and elements the states that data brings: loading, error, not found and empty.
- It lets each app have its own Not found page.

## Goal

A builder creates a variable from a data source, shapes it with a query written in SQL or built without code, and links it to elements, choosing how each value is shown.
- **Scope:** a variable is available to the pages, apps or whole project its scope names.
- **Data:** the builder works with development data unless they turn on **Apply live edits**. Published sites show live data and follow it as it changes.
- **States:** pages and data-linked elements have loading, error, not found and empty states, designed on the canvas from sensible defaults.
- **Loading:** how each variable loads on a published site is chosen automatically, and the builder can change it.

## Scope

- **Development and live data.** Each project's collections hold development data and live data separately. Collections, fields, variables and queries belong to the app and go live when it is published.
- **Apply live edits**, a builder switch that makes the canvas and the Data screen show and edit live data.
- **Reference fields**, which point at an item of another collection, so queries can join collections.
- **Variables**, made from a query, a fixed value or a URL parameter, each with a scope of pages, apps or the whole project.
- **Queries.** SQL with autocomplete and inline errors, and a visual builder that writes the same SQL, with a preview of the results.
- **Linking.** Element properties link to variables with display options. Text can mix its own words with values. A list variable linked to a container repeats its contents once per row.
- **States.** Ready, Loading, Error, Not found and Empty, for pages and for elements linked to data, with each app's Not found and Error pages.
- **Loading.** Each variable on a published site loads at publish or on each request, chosen automatically and changeable.

## Out of scope

- **Loading in the browser**, interactive state and user input. They need script on published sites, which the forms plan will bring. The loading model leaves room for a third mode, in the browser, and the Loading state is designed now for it.
- **External data sources** such as APIs and plugins. Variables take a source so they can be added without changing how variables, queries or links work, each with a development and a live configuration.
- **Writes from published sites** and per-visitor data, which need end-user identity.
- **Formulas** beyond display options and text with values. Queries can compute values in SQL meanwhile.
- **Layouts**, the headers and footers pages share, which are react-layout's shell. They are the next plan. Until then, a Not found page carries its own header and footer.

## Decisions

1. **Variables are the only way data reaches a page.** Elements never query; they link to variables. A query is written once and shown in as many places as needed.
2. **Queries are SQL**, in SQLite's dialect, read-only. The visual builder writes SQL. When the SQL uses more than the builder can show, the query keeps working, and the builder says it was edited in code and shows it read-only.
3. **Query text is never run.** Studio and the server parse it with a maintained SQL parser and check the tree:
   - a single `SELECT`;
   - only the project's collections as tables and their fields as columns;
   - only functions from an allowlist;
   - no other tables, `PRAGMA`, `ATTACH` or writes.

   The query is stored as the checked tree, with collections and fields named by ID and shown by name, so renaming either never breaks a query. The server compiles the tree to SQL that reads only the project's rows in one environment. Another project's data cannot be named, so it cannot be read.
4. **Development and live data are separate.**
   - Development data is for designing: samples made from the fields, free to wipe, and an owner's **Copy live data to development**.
   - Live data is the real content. Items keep their draft and published values for the content workflow.
   - Collections and fields are edited for development and go live on publish, as pages do. A change that does not fit the live data, such as a new required field or a changed type, shows what it affects before publishing.
5. **Apply live edits is a builder switch.**
   - **Off** (the default): the canvas, the query preview and the Data screen show development data, and edits there change development data.
   - **On:** they show live data, and edits there change it.
   - While it is on, Studio shows that edits are live. It lasts for the Studio session, so nobody starts a day editing live data by accident.
   - Editors only ever work with live data, so they have no switch.
6. **Published sites follow live data at once.** Publishing an item, or saving one that is published, updates every page that shows it, with no site publish needed. Saving a page updates the site through auto publish, as it does today.
7. **A release pins the app, not the data.** It holds the pages, variables, compiled queries and the collections' fields. Live data is read when pages render, and rendered pages are a cache of a release with the data at that moment. Restoring an older release renders it again with current live data. No data is snapshotted per release, because:
   - content and design change on their own schedules;
   - a deleted item should leave every release;
   - copies would grow with every publish.
8. **Fields only move forward; releases move back and forth.**
   - Restoring a release takes its pages, variables and queries live again, but never takes the collections' fields back. Fields added since stay, and editors keep every field they use.
   - Removing a field retires it instead of erasing it. Its values stay stored, so an older release that reads it still shows them; items made after it was removed have no value for it.
   - Erasing a field's values is a separate, explicit step for data that must go. It first lists the releases that read the field, which then show it as empty.

   This is how databases change shape without downtime: add first, remove only once nothing reads it.
9. **Loading is chosen per variable, automatically.**
   - **At publish:** the page is rendered when the site is published and rendered again in the background when the live data it read changes.
   - **On each request:** the page is rendered when visited, then cached until the data changes.
   - **Automatic** picks At publish when the variable's inputs are known ahead, and On each request when they come from the request, such as search parameters.
   - A page with a path parameter, such as `/posts/:slug`, is rendered at publish for each item when its items are known.
   - The variable shows what Automatic chose and why, and the builder can pick another mode.
10. **A variable's scope is chosen from a select.**
    - The scope can be this page, chosen pages, chosen apps or the whole project, mixed freely. An app in the scope covers all its pages, including pages added later.
    - New variables start scoped to the page they were made on.
    - Picking a variable outside its scope offers **Add this page to its scope** or **Duplicate for this page**, an independent copy.
    - Names are unique in the project, so a name always means one variable.
11. **Published sites run only stored queries.** The sites Worker renders from the queries its release holds, with parameters bound from the URL and the project taken from the release. Visitors can never send a query, and there is no public data API.
12. **States follow react-layout's model.**

    In react-layout:
    - a layout's states are variants of one structure, which keep the shell and replace a region;
    - defaults are defined once, and a resource overrides only what differs, as Studio's Data screen does with its skeleton;
    - the router decides which state shows.

    Here, in the same way:
    - A state is a variant of a page or element, made of overrides on its own elements, as size classes are. A state is designed on the canvas, not built as a separate page.
    - The app gives the defaults, a page overrides them, and an element linked to data overrides its own.
    - The runtime picks the state from the variables, as the router does for react-layout. An error goes to the nearest element or page with an Error design, as an error boundary does.
13. **react-layout does not ship a UI SDK for this.** Texivora mirrors react-layout's model as data in the kernel instead of depending on it, for three reasons:
    - Published pages are server-rendered HTML, not React.
    - Page documents must stay platform-neutral for mobile apps.
    - A UI SDK would tie react-layout to Studio's editor and design system.

    If Texivora later exports React code, react-layout is the natural target. Layouts, states and pages map one-to-one onto its layout definitions, render states and resources. A shared, serializable core can be pulled out of react-layout then, when it has two real users.

## Design

### Data

- `collection_items` gains `environment` (`development` or `live`). Existing items become live data, and empty development data shows samples.
- Collections keep their development fields and add `live_fields`, set when a publish takes them live. Live items are checked against the live fields.
- A field records when it was retired and whether its values were erased. Saving an item keeps the values of retired fields, unlike today, where the next save drops a removed field's values.
- A `reference` field type stores an item ID of a chosen collection in the same project. The item form picks the item, and the table shows its title.
- A project variables document, revisioned like the theme, holds every variable. A release copies the variables its pages can see, so it pins its queries. A variable stores:
  - its name, source and scope;
  - the checked query tree;
  - its inputs: URL path and search parameters, and other variables;
  - whether it must return a row (**Required**);
  - its loading mode, which is `automatic` unless chosen.
- Page documents move to version 10, adding three things:
  - **Links on elements.** A link stores a property, a variable path such as `posts.title`, and display options. Text stores a template of its own words and values.
  - **State overrides on elements**, beside the size-class overrides.
  - **A page's role**, `page`, `notFound` or `error`, which gives each app one Not found and one Error page.

### Changing fields and columns

Two kinds of column change, handled at different times.

**A collection's fields change.** Queries name fields by ID, so renaming one never breaks anything.

| Change                  | Studio while building                                                                                                      | An older release restored                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Field added             | Offered in the builder and autocomplete; existing items have no value                                                      | Ignored: its queries never name it                                                     |
| Field added as required | Needs a value for existing live items, or stays optional until they are filled; publishing shows how many items it affects | Ignored                                                                                |
| Field removed (retired) | Queries and links that use it show an error and block publishing until they are changed                                    | Reads the kept values; newer items read as empty                                       |
| Field's values erased   | Listed releases are warned about first                                                                                     | Reads as empty, so links show their empty display                                      |
| Field's type changed    | Values convert, with a preview of those that cannot, which become empty                                                    | Values are cast to the type the release pinned; ones that cannot be cast read as empty |
| Collection deleted      | Same as a removed field, for every field                                                                                   | Restoring asks to bring the collection back first                                      |

`SELECT *` is expanded to the field IDs when a query is checked, so a release's `*` means the fields it was published with, never fields added later.

**A query's result columns change.** Links name a variable and a column: the field ID for a plain field, or the alias for a computed column such as `count(*) AS comments`.
- A column the query adds appears in the link picker; nothing changes.
- A column the query no longer returns breaks the links to it. Each one shows a warning chip, and its element shows its own placeholder on the canvas.
- Publishing lists the broken links and refuses until each is relinked or unlinked. A release is checked at publish, so its queries, links and fields always agree; only a restore against fields changed since can differ, and the rules above cover it.

### Queries

- A `queries` package used by Studio and the backend. It parses SQL with a maintained parser, checks the tree, describes it for the visual builder, and compiles it for an environment.
  - Each collection the query names becomes a common table expression. It reads that collection's rows in the environment and reads each field out of the stored values by ID. Live data only ever exposes published values.
  - Results are capped at 1,000 rows and a time limit, and the variable's type comes from the result's columns.
- Inputs are named parameters, such as `:slug`, bound to a URL parameter or another variable.
- The first step compares parsers against the check list: `node-sql-parser` (plain JavaScript) and sqlparser-rs built to WebAssembly. Both must parse SQLite's dialect and give a tree that can be turned back into SQL.

### States

| State     | Shows when                                                                                                  | Default design                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Ready     | The data is there                                                                                           | The design itself                                                                                |
| Loading   | The data is not there yet: on the canvas while it loads, and on published sites once browser loading exists | A skeleton drawn from the design: text becomes bars and images become blocks, at their own sizes |
| Error     | A variable failed to load                                                                                   | The nearest element or page with an Error design; the app's Error page last                      |
| Not found | A page's required variable has no row, or no page has the address                                           | The app's Not found page                                                                         |
| Empty     | A linked list has no rows                                                                                   | The list shows nothing                                                                           |

- **Who has states.** Pages have Loading, Error and Not found. An element linked to data has Loading, Error and, for a list, Empty.
- **Overrides.** A state override changes the same things a size-class override can: sizing, position, visibility, layout and appearance. It applies on top of the size class, in every size class.
- **Elements that belong to one state**, such as an error message, are hidden in Ready and shown in their states. The inspector's **Show in** picks the states.
- **Required variables.** A variable that returns one row can be marked **Required**. Automatic marks one whose filter uses a path parameter, so a missing post is a missing page.
- **Each app gets a Not found page and an Error page**, created with a default design and edited like any page. They can use variables, for example to show recent posts. A page can design its own Not found and Error states instead, such as "This post was not found" inside the post page's design.

### Studio

- **Variables panel** beside Layers. It lists the variables this page can see, the page's own first. **New variable** asks for a source and a scope; a collection starts as all its items, ready to use.
- **Scope select:** a multi-select with Whole project at the top, then each app with its pages beneath it.
- **Query editor**, opened from a variable. It has Visual and SQL tabs over one query, with a results table from the data Apply live edits chooses.
  - The SQL tab uses CodeMirror 6 and `@codemirror/lang-sql`. It completes collections, fields, parameters and allowed functions from the project's schema, and shows the server's check results as inline errors.
- **Linking.** Every property that can show data gets a link button. A linked property shows a chip, such as `posts › title`. Clicking it opens display options: date and number formats, text case, truncation, and what to show when empty. Text can insert values among its own words.
- **Lists.**
  - Linking a list variable to a container makes its contents the item template, repeated in the container's layout.
  - Inside it, elements link to the row's fields.
  - Dragging a list variable onto the canvas makes a container with a card whose fields are already linked.
  - The copies of each row are drawn inert and outside selection, as the first attempt did.
- **State switcher.** It sits in the project bar beside the size classes and lists the states of the selected page or data-linked element.
  - Choosing a state shows it on the canvas, and edits go into that state's overrides.
  - The inspector shows override markers and resets for states, as it does for size classes.
- **Not found and Error pages** are listed under each app's pages.
- **Apply live edits** sits in the project bar. While it is on, the bar is marked live. The Data screen follows the same switch.
- **Placeholders**, a canvas view option, shows each element's own values instead of data.

### Published sites

- The renderer resolves variables and states before rendering, so the output stays server-rendered HTML and CSS with no script.
- **Pages loaded at publish** are rendered into the release. A change to live data queues the pages that read it to render again.
- **Pages loaded on each request** are rendered by the sites Worker. They are cached under the release, the path and a data version that changes with the project's live data, so no purge is needed.
- Pages with path parameters render one page per row, such as one per post, at its own address.
- **Unknown addresses and required variables with no row** get the Not found design with a 404 status, instead of the platform's 404 page.
- **A failed query** gets the nearest Error design. When the page's own Error state shows, the status is 500 and the page is not cached.

## Delivery sequence

1. **Plan.** This plan, its decisions, and the data binding plan pointing here for steps 4 to 6.
2. **Development and live data.**
   - Environments for items and live fields for collections, with a migration.
   - Samples, Copy live data to development, and Apply live edits on the Data screen.
   - Publishing takes fields live.
   - Removing a field retires it and keeps its values; erasing them is separate.
   - Changing a field's type converts its values after a preview.
3. **Reference fields**, with joins in mind: the field type, the item picker and the table cell.
4. **Queries.** The `queries` package, the preview operation, and the query editor with autocomplete, inline errors, the visual builder and results.
5. **Variables and linking.**
   - The project variables document, scopes and the Variables panel.
   - Page document version 10 with links.
   - Links with display options, text with values, lists with templates, and Apply live edits on the canvas.
6. **States.**
   - State overrides, the state switcher, Show in and skeleton defaults.
   - Required variables.
   - Each app's Not found and Error pages, served by published sites for unknown addresses.
7. **Published data.**
   - Variables and states resolved in the renderer, rendering on request in the sites Worker, and rendering again when live data changes.
   - Automatic loading, pages with path parameters, and restoring releases against current data.
8. **Hardening.** Limits, docs, and a browser journey from a collection to its published list, item and Not found pages.

Each step is one pull request in a stack, and each leaves main deployable.

## Completion evidence

- **Query check tests.** Rejected: writes, `PRAGMA`, `ATTACH`, unknown tables and functions, another project's collection IDs, and several statements. A visual query turned into SQL and back gives the same query.
- **Cross-project tests.** A query cannot read another project's data, in either environment. The sites Worker runs only queries its release stores.
- **Environment tests.**
  - Development edits never reach a live site.
  - Unpublished live items never reach one either.
  - With Apply live edits on, builder edits change live data and the site follows at once.
  - Editors cannot read or change development data.
- **Scope tests.**
  - A variable is offered only where its scope reaches.
  - An app in a scope covers a page added later.
  - Add this page to its scope and Duplicate for this page do what they say.
  - Names stay unique.
- **Loading tests.** Automatic picks At publish without request inputs and On each request with them, and restoring a release shows current data.
- **Field change tests.** An older release is restored after a field was added, retired, erased and changed type:
  - a retired field still shows its kept values;
  - an erased one reads as empty;
  - a changed one is cast or reads as empty;
  - `SELECT *` returns only the fields the release pinned.

  Publishing refuses links to columns a query no longer returns.
- **State tests.**
  - An unknown address and a missing post get the app's Not found page with a 404 status.
  - A failed query reaches the nearest Error design.
  - An empty list shows its Empty design.
  - The default skeleton has the design's boxes.
  - State overrides apply on top of size classes.
- **Browser journey.**
  1. Create Posts with development items and make a variable with a filter in the visual builder.
  2. Edit the filter in SQL with autocomplete.
  3. Link a list and an item page, design the list's Empty state and the app's Not found page, then publish.
  4. Turn on Apply live edits, edit an item, and check the site follows.
  5. Visit a missing post.

## Risks

- **The query check guards every tenant's data.** It is an allowlist over a parsed tree, compiled from the tree and never from text, with fuzz tests and the cross-project tests above.
- **Editing live data by mistake.** Apply live edits is off by default, ends with the session, marks the project bar while on, and live edits are audited.
- **Rendering on request costs Worker time.** Automatic prefers rendering at publish, and request renders are cached by data version.
- **Development and live fields drift apart.** Publishing shows what a field change does to live items before taking it live.
- **Retired fields keep data people meant to remove.** Removing a field says that its values are kept for older releases and offers to erase them, and erasing is audited.
- **States multiply design work.** Every state has a default, so none has to be designed; designing one is a choice.
- **The interface could get heavy.** New variables start as all items, dragging a list onto the canvas builds a working card, and loading is automatic. The query editor is there when needed, not in the way.
- **Parser gaps.** A parser that misreads SQLite fails closed: the query is rejected, never run unchecked.

## Open questions

- Do item pages need their own title and description for search engines in this slice, or do they use values through text with values?

## Status

Not started. The first attempt at step 4 of the data binding plan is parked on the local branch `wip/page-bindings`. Its canvas copies, sample items, the read of all a collection's items and the check that a page names only its own project's collections carry over to steps 5 to 7.
