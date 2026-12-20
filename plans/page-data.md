# Page data plan

This plan replaces steps 4 to 6 of the [data binding plan](data-binding.md). Steps 1 to 3 stand: project roles, collections and items, and the Data screen.

The [components plan](components.md) revises how steps 5 and 6 link data, show lists and design states: values are linked from an action bar on the selected element, lists are components filled from variables, and states are automatic. The rest of step 6 follows it.

A first attempt at step 4 put a repeat and field bindings straight on elements. It worked, but it was hard to follow and could only show one collection's items in one place. This plan builds data into pages through variables instead, so any data can be shaped, shared and shown anywhere. It also does three more things:
- It separates the data builders design with from the data live sites show.
- It gives any element states: built-in ones for loading, errors, missing data and empty lists, and custom ones with conditions for showing content conditionally.
- It lets each app have its own Not found page.

## Goal

A builder creates a variable from a data source, shapes it with a query written in SQL or built without code, and links it to elements, choosing how each value is shown.
- **Scope:** a variable is available to the pages, apps or whole project its scope names.
- **Data:** the canvas uses development data and follows applied query edits. The Data query editor follows the Data screen's selected Live or Development environment. Published sites show live data and follow it as it changes.
- **States:** any element can have states, built in or custom, designed on the canvas and shown when their conditions hold.
- **Loading:** how each variable loads on a published site is chosen automatically, and the builder can change it.

## Scope

- **Development and live data.** Each project's collections hold development data and live data separately, over one shared set of fields. Variables and queries belong to the app and go live when it is published; each release pins the fields it was published with.
- **Reference fields**, which point at an item of another collection, so queries can join collections.
- **Variables**, made from a query, a fixed value or a URL parameter, each with a scope of pages, apps or the whole project.
- **Queries.**
  - SQL with autocomplete and inline errors, and a visual builder that writes the same SQL, with a preview of the results.
  - **Apply live edits** decides whether the canvas follows a query as it is edited.
- **Linking.** Element properties link to variables with display options. Text can mix its own words with values. A list variable linked to a container repeats its contents once per row.
- **States.**
  - Built-in Loading, Error, Not found and Empty states, and custom states with conditions, on any element.
  - Each app's Not found and Error pages.
- **Loading.** Each variable on a published site loads at publish or on each request, chosen automatically and changeable.

## Out of scope

- **Loading in the browser**, interactive state and user input. They need script on published sites, which the forms plan will bring. The loading model leaves room for a third mode, in the browser, and the Loading state is designed now for it.
- **Interaction states** such as hover, focus and pressed. States take them later as another kind of condition.
- **External data sources** such as APIs and plugins. Variables take a source so they can be added without changing how variables, queries or links work, each with a development and a live configuration.
- **Writes from published sites** and per-visitor data, which need end-user identity.
- **Formulas** beyond display options, text with values and state conditions. Queries can compute values in SQL meanwhile.
- **Layouts**, the headers and footers pages share, which are react-layout's shell. They are the next plan. Until then, a Not found page carries its own header and footer.

## Decisions

1. **Variables are the only way data reaches a page.** Elements never query; they link to variables. A query is written once and shown in as many places as needed.
2. **Queries are SQL**, in SQLite's dialect, read-only. The visual builder is a flow chart of steps that writes the same SQL. Each step offers only what fits after the steps before it, so the choices narrow as the query is built. When the SQL uses more than the flow can show, the query keeps working, and the builder says it was edited in code and shows it read-only.
3. **Query text is never run.** Studio and the server parse it with a maintained SQL parser and check the tree:
   - a single `SELECT`;
   - only the project's collections as tables and their fields as columns;
   - only functions from an allowlist;
   - no other tables, `PRAGMA`, `ATTACH` or writes.

   The query is stored as the checked tree, with collections and fields named by ID and shown by name, so renaming either never breaks a query. The server compiles the tree to SQL that reads only the project's rows in one environment. Another project's data cannot be named, so it cannot be read.
4. **Development and live data are separate.**
   - Development data is for designing: samples made from the fields, free to wipe, and **Copy live data**, which replaces it with copies of the live items' drafts. Owners and designers use both; they already read live drafts.
   - Live data is the real content. Items keep their draft and published values for the content workflow.
   - The canvas always shows development data. The Data screen's read-only query editor follows its Live/Development switch, while canvas previews remain on development data. Query previews still require design permission; live queries read the same drafts as collection browsing. Editors work with live items on the Data screen.
   - Development and live data share one set of fields, so a field change applies to both at once. That is safe because fields only move forward (decision 8) and each release pins the fields it was published with. A change that does not fit the live data, such as a changed type, shows what it affects before it is saved. A separate copy of the fields for live data would double every check, make copying live data convert between two sets of fields, and compile queries against different fields in each environment.
5. **Apply live edits is a switch in the query editor.**
   - **On** (the default): the results and the canvas follow the query as it is edited, after a short pause. While the query has an error, they keep the last result that worked.
   - **Off:** they change only when the query is applied, for slow queries or ones edited in several steps.

   Either way, query edits are a draft until saved, as page edits are.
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
12. **Any element can have states, and each state has a condition.**
    - **Any element can have them,** from a page's root to a card, a list row or a single text. A state is a variant of the element and everything inside it, made of overrides as size classes are, and designed on the canvas.
    - **Built-in states** watch the data the element shows:
      - **Loading** while its data is not there yet.
      - **Error** when a variable failed to load.
      - **Not found** when a one-row variable has no row, such as a CRM's contact panel for a contact that was deleted.
      - **Empty** when a list has no rows.
    - **Custom states** have a name and a condition over variables, such as `contact.status = 'archived'`. Conditions are written in SQL or built without code, like a query's filter. Inside a list, a condition can use the row, so each row shows its own state.
    - **One state at a time.** An element shows the first state in its list whose condition holds, built-in states first, and Ready otherwise. Custom states can be reordered.
    - **Fallbacks for undesigned states:**
      - Loading draws a skeleton.
      - Error goes to the nearest element with an Error design, as an error boundary does, ending at the app's Error page.
      - Not found goes up the same way only for a **Required** variable, ending at the app's Not found page with a 404 status. Any other missing row shows the element with its empty values, and the page stays.

    This follows react-layout's model:
    - a layout's states are variants of one structure;
    - defaults are defined once and overridden where they differ;
    - the runtime picks the state, as react-layout's router does.
13. **react-layout does not ship a UI SDK for this.** Texivora mirrors react-layout's model as data in the kernel instead of depending on it, for three reasons:
    - Published pages are server-rendered HTML, not React.
    - Page documents must stay platform-neutral for mobile apps.
    - A UI SDK would tie react-layout to Studio's editor and design system.

    If Texivora later exports React code, react-layout is the natural target. Layouts, states and pages map one-to-one onto its layout definitions, render states and resources. A shared, serializable core can be pulled out of react-layout then, when it has two real users.

## Design

### Data

- `collection_items` gains `environment` (`development` or `live`). Existing items become live data. A new collection's development data starts with three samples, stored like any item so they can be edited and queried, and **Add sample items** adds more. Each environment has its own addresses, order and item limit, and reading or writing development data needs `design`.
- Development and live items share the collection's fields; there is no separate live copy.
- A field records when it was retired and whether its values were erased. Saving an item keeps the values of retired fields, unlike today, where the next save drops a removed field's values.
- A `reference` field type stores an item ID of a chosen collection in the same project. The item form picks the item, and the table shows its title.
- A project variables document, revisioned like the theme, holds every variable. A release copies the variables its pages can see, so it pins its queries. A variable stores:
  - its name, source and scope;
  - the checked query tree;
  - its inputs: URL path and search parameters, and other variables;
  - whether it must return a row (**Required**);
  - its loading mode, which is `automatic` unless chosen.
- Page documents move to version 10, adding four things:
  - **Links on elements.** A link stores a property, a variable path such as `posts.title`, and display options. Text stores a template of its own words and values.
  - **States on elements.** Each state has an ID, a name, whether it is built in, and its order. A custom state also stores its condition as a checked expression tree.
  - **State overrides**, keyed by state ID, beside the size-class overrides. An element applies the overrides for the state its own element and each element around it are in, the innermost last.
  - **A page's role**, `page`, `notFound` or `error`, which gives each app one Not found and one Error page.

### Changing fields and columns

Two kinds of column change, handled at different times.

**A collection's fields change.** Queries name fields by ID, so renaming one never breaks anything.

| Change                  | Studio while building                                                                                                      | An older release restored                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Field added             | Offered in the builder and autocomplete; existing items have no value                                                      | Ignored: its queries never name it                                                     |
| Field added as required | Needs a value for existing live items, or stays optional until they are filled; publishing shows how many items it affects | Ignored                                                                                |
| Field removed (retired) | Queries, links and conditions that use it show an error and block publishing until they are changed                        | Reads the kept values; newer items read as empty                                       |
| Field's values erased   | Listed releases are warned about first                                                                                     | Reads as empty, so links show their empty display                                      |
| Field's type changed    | Values convert, with a preview of those that cannot, which become empty                                                    | Values are cast to the type the release pinned; ones that cannot be cast read as empty |
| Collection deleted      | Same as a removed field, for every field                                                                                   | Restoring asks to bring the collection back first                                      |

`SELECT *` is expanded to the field IDs when a query is checked, so a release's `*` means the fields it was published with, never fields added later.

**A query's result columns change.** Links and conditions name a variable and a column: the field ID for a plain field, or the alias for a computed column such as `count(*) AS comments`.
- A column the query adds appears in the link picker; nothing changes.
- A column the query no longer returns breaks the links and conditions that use it. Each shows a warning, and its element shows its own placeholder on the canvas.
- Publishing lists what broke and refuses until each is fixed or removed. A release is checked at publish, so its queries, links, conditions and fields always agree; only a restore against fields changed since can differ, and the rules above cover it.

### Queries

- A `queries` package used by Studio and the backend. It parses SQL with a maintained parser, checks the tree, describes it for the visual builder, and compiles it for an environment.
  - Each collection the query names becomes a common table expression. It reads that collection's rows in the environment and reads each field out of the stored values by ID. Live data only ever exposes published values.
  - Results are capped at 1,000 rows and a time limit, and the variable's type comes from the result's columns.
- Inputs are named parameters, such as `:slug`, bound to a URL parameter or another variable.
- **State conditions** are single SQL expressions, parsed and checked by the same package against the variables in scope and the row, if any. They are evaluated against resolved values when a page renders, never sent to the database.
- The first step compares parsers against the check list: `node-sql-parser` (plain JavaScript) and sqlparser-rs built to WebAssembly. Both must parse SQLite's dialect and give a tree that can be turned back into SQL.

### Visual builder

The Visual tab draws the query as a flow chart, top to bottom, laid out automatically like a Mermaid diagram rather than placed by hand.

- **It starts with one node,** the source: a collection, chosen from the project's collections.
- **The collection chooser is the only initial node.** Once a collection is chosen, the result and contextual **+** controls appear. Each **+** opens an icon-only circular chooser immediately to its right, containing only steps that fit there. Tooltips name the icons on hover and focus. The circle reveals its options clockwise and closes counterclockwise, including after choosing a step. New nodes appear with a short scale/blur poof; deleted nodes poof out before being removed. Keyboard navigation, Escape dismissal and reduced-motion preferences remain supported.
- **The steps** follow the order SQL runs a query, so each turns into one part of a single `SELECT`:

  | Step    | What it offers                                                                                                                                                                                              | SQL        |
  | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
  | Source  | The project's collections                                                                                                                                                                                   | `FROM`     |
  | Join    | Only collections linked to one already in the flow by a reference field, either way, named by the link, such as **Authors, by Author**; whether rows without a match stay                                   | `JOIN`     |
  | Filter  | Conditions on the columns so far. Operators fit each column's type: before and after for dates, a choice's own options, contains for text. Values are fixed, a URL parameter or a variable of the same type | `WHERE`    |
  | Group   | Columns to group by, and summaries that fit their types: count for any column, sum and average only for numbers                                                                                             | `GROUP BY` |
  | Filter  | After a group, conditions on the grouped columns and summaries only                                                                                                                                         | `HAVING`   |
  | Sort    | The columns so far, each ascending or descending                                                                                                                                                            | `ORDER BY` |
  | Columns | Which columns to keep, their names and order                                                                                                                                                                | `SELECT`   |
  | Limit   | At most a number of rows, or **First row**, which makes the variable one record and offers **Required**                                                                                                     | `LIMIT`    |

- **Choices narrow as the flow grows.**
  - Every picker lists only the columns that reach its step, with their types.
  - After a group, only grouped columns and summaries go on.
  - After First row, only Columns can follow.
  - A step that would need a nested query, such as filtering the first ten rows, is not offered; it can be written on the SQL tab.
- **Each node says what it does in plain words,** such as "Published on is after January 1" or "Newest first", and shows how many development rows reach it. Selecting a node shows the rows at that point in the results table.
- **Changing an earlier step** checks the steps after it. A step that no longer fits, such as a filter on a column a new Columns step dropped, turns red with what to fix, instead of being removed.
- **The last node is the result.** It shows the variable's type, such as "List of Posts, 5 columns" or "One Post".
- **SQL and the flow are one query.** The flow writes SQL in the order above. SQL that fits that shape, one `SELECT` with these clauses, opens as a flow, and anything else opens read-only with a note that it was edited in code.
- **Drawing:** the chart uses React Flow (`@xyflow/react`) and dagre. Selecting a node animates it into a larger inline editor and brings it into view at a readable scale. Collapsing it restores the overview. Mermaid is a visual reference, not the editor engine.
- **State conditions** use the Filter step's condition editor, with the same narrowing.

The agreed advanced-filtering follow-up is a generic, typed expression system shared by SQL and Visual, with plain-language conditions first and nested transformations, functions and groups revealed as needed. Functions belong to one registry with argument types, return types and compilation rules. Dataset operations such as ranking and selecting every nth row need explicit, stable ordering before pagination. Titles containing even numbers and selecting every fourth title are acceptance examples for that general system, not dedicated filter types. General number extraction, window operations and the corresponding visual expression controls remain unimplemented; the radial chooser changes only graph interaction and does not claim to add those query capabilities.

### States

| State          | Shows when                                                                                                            | Without its own design                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Loading        | The element's data is not there yet: on the canvas while it loads, and on published sites once browser loading exists | A skeleton drawn from the design: text becomes bars and images become blocks, at their own sizes                                |
| Error          | A variable the element shows failed to load                                                                           | The nearest element around it with an Error design; the app's Error page last                                                   |
| Not found      | A one-row variable the element shows has no row                                                                       | For a Required variable, the nearest element with a Not found design, then the app's Not found page; otherwise its empty values |
| Empty          | A list linked to the element has no rows                                                                              | The list shows nothing                                                                                                          |
| A custom state | Its condition holds                                                                                                   | Not shown: a custom state exists only once designed                                                                             |
| Ready          | No other state holds                                                                                                  | The design itself                                                                                                               |

- **Conditional content** is a custom state that shows or hides parts of an element. For example:
  - a card's **Overdue** state, `invoice.due < date('now')`, shows a red badge;
  - a page's **Signed out** state, once per-visitor data exists.

  The inspector's **Show in** picks the states an element appears in, so an element can belong to one state only.
- **Overrides.** A state override changes the same things a size-class override can: sizing, position, visibility, layout and appearance. It applies on top of the size class, in every size class.
- **Nesting.** States of elements inside each other combine, the inner element's overrides last, so a list row's state and its page's state can both apply.
- **Required variables.** A one-row variable can be marked **Required**, which makes a missing row a missing page with a 404 status. Automatic marks one whose filter uses a path parameter, so a missing post at `/posts/:slug` is a missing page. A contact panel inside a dashboard is not required, so a missing contact shows the panel's Not found state and the dashboard stays.
- **Each app gets a Not found page and an Error page**, created with a default design and edited like any page. They serve unknown addresses and errors no element designed for. They can use variables, for example to show recent posts.

### Studio

- **Variables panel** beside Layers. It lists the variables this page can see, the page's own first. **New variable** asks for a source and a scope; a collection starts as all its items, ready to use.
- **Scope select:** a multi-select with Whole project at the top, then each app with its pages beneath it.
- **Query editor**, opened from a variable. It has Visual and SQL tabs over one query, with a results table from development data. The Visual tab is the flow chart described above.
  - The SQL tab uses CodeMirror 6 and `@codemirror/lang-sql`. It completes collections, fields, parameters and allowed functions from the project's schema, and shows the server's check results as inline errors.
  - **Apply live edits** sits in its toolbar. While it is off, an **Apply** button applies the query.
- **Linking.** Each text, image and image-description property has a link button that focuses its controls in the inspector's Data links section. Linked properties show a chip with their variable and column names. The section offers display options for each text value: date and number formats, text case, truncation, and what to show when empty. Text mixes its own words with named placeholders while the document keeps stable IDs.
- **Lists.**
  - Linking a list variable to a container makes its contents the item template, repeated in the container's layout.
  - Inside it, elements link to the row's fields.
  - Dragging a list variable onto the canvas makes a container with a card whose fields are already linked.
  - The copies of each row are drawn inert and outside selection, as the first attempt did.
- **States section** in the inspector of every element.
  - It lists the element's states in order, with **Add state** offering the built-in states its data allows and **Custom state**.
  - A custom state's condition is edited like a query's filter, with the same Visual and SQL tabs and autocomplete.
- **State switcher.** It sits in the project bar beside the size classes and lists the selected element's states.
  - **Automatic** shows each element in the state its development data puts it in.
  - Choosing a state shows it on the canvas, and edits go into that state's overrides.
  - The inspector shows override markers and resets for states, as it does for size classes.
- **Not found and Error pages** are listed under each app's pages.
- **The Data screen** keeps queries in a height-resizable bottom dock, with editor and results beside each other and a content-area maximize option. Visual step controls stay in the graph. The redundant Data heading is omitted from the layout. The first live-item mutation asks for confirmation per project and browser-tab session; cancelling sends no write. Its environment switch separates development and live data. Editors see live data only; designers and owners see both.
- **Placeholders**, a canvas view option, shows each element's own values instead of data.

### Published sites

- The renderer resolves variables, links and states before rendering, so the output stays server-rendered HTML and CSS with no script.
- **Pages loaded at publish** are rendered into the release. A change to live data queues the pages that read it to render again.
- **Pages loaded on each request** are rendered by the sites Worker. They are cached under the release, the path and a data version that changes with the project's live data, so no purge is needed.
- Pages with path parameters render one page per row, such as one per post, at its own address.
- **Unknown addresses and Required variables with no row** get the Not found design with a 404 status, instead of the platform's 404 page.
- **A failed query** gets the nearest Error design. When the app's Error page shows, the status is 500 and the page is not cached.

## Delivery sequence

1. **Plan.** This plan, its decisions, and the data binding plan pointing here for steps 4 to 6.
2. **Development and live data.**
   - Environments for items, with a migration.
   - Samples, Copy live data, and the Data screen's environment switch.
   - Removing a field retires it and keeps its values; erasing them is separate.
   - Changing a field's type converts its values after a preview.
3. **Reference fields**, with joins in mind: the field type, the item picker and the table cell.
4. **Queries.** The `queries` package, the preview operation, and the query editor with autocomplete, inline errors, the flow chart builder, results and Apply live edits.
5. **Variables and linking.**
   - The project variables document, scopes and the Variables panel.
   - Page document version 10 with links.
   - Links with display options, text with values, and lists with templates, with the canvas following query edits.
6. **States.**
   - States and state overrides on any element.
   - Built-in states and custom states with conditions.
   - The States section, the state switcher, Show in and skeleton defaults.
   - Required variables.
   - Each app's Not found and Error pages, served by published sites for unknown addresses.
7. **Published data.**
   - Variables, links and states resolved in the renderer, rendering on request in the sites Worker, and rendering again when live data changes.
   - Automatic loading, pages with path parameters, and restoring releases against current data.
8. **Hardening.** Limits, docs, and a browser journey from a collection to its published list, item and Not found pages.

Each step is one pull request in a stack, and each leaves main deployable.

## Completion evidence

- **Query check tests.** Rejected: writes, `PRAGMA`, `ATTACH`, unknown tables and functions, another project's collection IDs, and several statements. A visual query turned into SQL and back gives the same query. Conditions are checked the same way.
- **Cross-project tests.** A query cannot read another project's data, in either environment. The sites Worker runs only queries its release stores.
- **Environment tests.**
  - Canvas previews never read live data. Data query previews read only the chosen environment and clear retained rows when that environment changes.
  - Development edits never reach a live site.
  - Unpublished live items never reach one either.
  - A live item published on the Data screen updates the site at once.
  - Editors cannot read or change development data.
- **Visual builder tests.**
  - Each step offers only the columns, operators, values and next steps that fit after the steps before it.
  - Joins are offered only along reference fields.
  - A flow turned into SQL and back gives the same flow.
  - Changing an earlier step marks later steps that no longer fit.
- **Apply live edits tests.**
  - On, the canvas follows a query as it is typed and keeps the last good result through errors.
  - Off, it changes only when the query is applied.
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

  Publishing refuses links and conditions that use columns a query no longer returns.
- **State tests.**
  - An unknown address and a missing post get the app's Not found page with a 404 status.
  - A missing contact in a panel shows the panel's Not found state, and the page stays.
  - A failed query reaches the nearest Error design.
  - An empty list shows its Empty design.
  - A custom state shows when its condition holds, row by row inside a list, and the first state that holds wins.
  - Nested states combine, the inner element's last.
  - The default skeleton has the design's boxes.
  - State overrides apply on top of size classes.
- **Browser journey.**
  1. Create Posts with development items and make a variable with a filter in the visual builder.
  2. Edit the filter in SQL with autocomplete and watch the canvas follow it.
  3. Link a list and an item page.
  4. Design the list's Empty state, an **Archived** state on its card, and the app's Not found page.
  5. Publish.
  6. Publish a live item on the Data screen and check the site follows.
  7. Visit a missing post.

## Risks

- **The query check guards every tenant's data.** It is an allowlist over a parsed tree, compiled from the tree and never from text, with fuzz tests and the cross-project tests above.
- **Editing live data by mistake.** The builder never shows live data. The Data screen marks live data clearly, and live edits are audited.
- **Rendering on request costs Worker time.** Automatic prefers rendering at publish, and request renders are cached by data version.
- **A field change reaches live data at once.** Fields are shared, so a change shows what it does to live items before it is saved: how many lose a value in a type change, and how many lack a new required field.
- **Retired fields keep data people meant to remove.** Removing a field says that its values are kept for older releases and offers to erase them, and erasing is audited.
- **States multiply design work.** Built-in states have defaults, and custom states exist only once designed, so no state has to be designed.
- **Conditions put logic in designs.** They are expressions over variables, checked like queries. The state switcher's Automatic view shows the state each element is in with the current data, so it is visible why something shows.
- **The interface could get heavy.** New variables start as all items, dragging a list onto the canvas builds a working card, and loading is automatic. The query editor is there when needed, not in the way.
- **Parser gaps.** A parser that misreads SQLite fails closed: the query is rejected, never run unchecked.

## Open questions

- Do item pages need their own title and description for search engines in this slice, or do they use values through text with values?

## Status

Steps 1 to 4 are done, step 2 on the branch `feat/data-environments`, step 3 on `feat/reference-fields` and step 4 on `feat/queries`. Step 4 chose `node-sql-parser` and dagre; see the [decision register](../docs/decisions.md). Queries are kept in the browser until step 5 saves them in variables. Erasing a field's values does not list the releases that read it yet, since no release reads collections until step 7; step 7 adds that warning. The first attempt at step 4 of the data binding plan is parked on the local branch `feat/page-bindings-attempt`. Its canvas copies, sample items, the read of all a collection's items and the check that a page names only its own project's collections carry over to steps 5 to 7.

Step 5 is implemented on `feat/variables`: revisioned variables, scoped inspector links, display formatting, inert list copies, drag-in list cards and variable-query drafts shown beside a page. The query workbench and first-live-edit confirmation are included in this slice. States remain step 6 and published variable resolution remains step 7. Existing static releases continue to use placeholder content; no production migration is run as part of validation.

Step 7 is started on `feat/published-data`: variables, links, states and lists whose inputs are known ahead are rendered at publish from published live items, and again when those change. Path parameters, loading on each request, the Not found and Error pages, and the warning before erasing a field that a release reads remain.
