# Static site essentials plan

What Studio still needs before someone can build, publish and host a complete static site with it: real collection data on published pages, sticky elements, theme import, icons, links inside text, hover designs and custom domains.

## Where things are today

| A static site needs                                | Today                                                                           | Step |
| -------------------------------------------------- | ------------------------------------------------------------------------------- | ---- |
| Lists of cards from a collection                   | A component can be filled from a variable                                       | Done |
| Showing a collection without queries or components | **Collection** adds a list whose fields and rows can be chosen in the inspector | 2    |
| Real content on published pages                    | Variables, links, states and lists show published live items and follow them    | Done |
| A page for each item, such as a post               | A page that reads its address shows its own content                             | 3    |
| A column that stays in view while the rest scrolls | An element flows or is placed freely                                            | 4    |
| An existing brand's colors and type                | Tokens are entered one by one in the theme editor                               | 5    |
| Icons                                              | Only the loading indicator has icons, and the asset library refuses SVG files   | 6    |
| A link inside a sentence                           | A whole text element links, not some of its words                               | 7    |
| Cards that change on hover                         | No hover design                                                                 | 7    |
| The owner's own domain                             | Sites are served on `*.texivora.app`                                            | 8    |

A light and dark switch and tooltips need script on published pages, which they do not run. They wait. Until then a theme can follow the visitor's setting, and icons get an accessible name.

## Order

Each step is one or more stacked pull requests, each with tests, docs and a changeset.

1. **Fill a component from a variable.** Done. Step 5 of the [components plan](components.md): **Fill from**, matching props to columns, and one copy per row.
2. **Show a collection on a page,** below. In progress: parts 1 and 2 are implemented, and part 3 is next. Variables, links, filled components and lists already publish from live items, and follow them when they change.
3. **Publish real data,** the rest of steps 6 and 7 of the [page data plan](page-data.md), whose decisions apply: pages with path parameters, such as `/posts/:slug`, filled from the item they name; loading on each request for variables that need it, in the sites Worker; required variables, so an item page with no item is Not found; each app's Not found and Error pages, served for unknown addresses and failures; and listing the releases that read a field before its values are erased. Development samples must never reach a published page.
4. **Sticky elements.**
5. **Theme import** from a file and from a website address.
6. **Icon packs**, the first installable plugins.
7. **Links inside text and hover designs.**
8. **Custom domains.**
9. **Themes through an agent (MCP).**

Step 3's page for each item uses step 2's fields. Steps 4 to 7 do not depend on each other. Step 9 uses step 5's import and validation. Building a static site does not need it, so it can move up without changing the rest.

## Show a collection on a page

Showing a collection must take no knowledge of queries, components or props. The rule is one sentence: **drag a field where you want it to show.**

1. **Add it.** **Collection** in the canvas toolbar, or dragging a collection from the Data section of the sidebar, puts a list of its items on the page. Its first item shows the collection's title field and one more, so it is never empty; once images can be linked in part 3, it shows the image field too.
2. **Choose what each item shows.** With the list selected, the panel shows the collection's fields as chips. Dropping a chip on the canvas inside an item adds it as an element: text for text, numbers and dates, an image for an image, a button for a link. Dropping it into a text, a button's label or an image puts it where it lands. A text can hold several fields with words around them, so "By `Author` on `Date`" is one text.
3. **Choose how.** A field is part of an ordinary element, styled like any other. Clicking a field's chip in a text chooses how it reads, such as a date's format. Backspace removes it whole; a field cannot be half deleted or misspelled.
4. **Choose where.** Everything inside the first item can be moved, grouped and mixed with elements of its own, and every item follows. An item is whatever is built in it, from one line of text to a whole section. A copy of a component is one more element it can hold.
5. **Choose which items.** The panel sorts them, filters them with plain conditions such as "Featured is on", and limits how many show, without SQL. It writes an ordinary query that the Data page can open and change. A query written by hand can be shown the same way.
6. **Lay the list out** as a stack, a row or a grid, with a gap and, for a grid, a number of columns. It has the Empty, Loading and Error states lists already have.

Inside text, **+ Field** and typing `/` open the same chips as dragging does. The canvas shows real values while editing, never codes. Fields outside any list read the first item, as linked values do now.

Underneath, a list is a rectangle with `list: { variable }` (page document version 15). It repeats all of its contents once per row of the variable, and the elements inside link to its columns as linked values do. Expanding it gives the stack filled copies already become, so drawing, publishing and following live data stay one path. The query a list writes is a variable like any other, named after its collection and scoped to the page.

Containers repeating their contents was removed in version 14 because choosing a variable for a container and then linking rows was hard to follow. The difference here is that the list is made from the collection, with its first item already built, and fields are dragged rather than picked from a variable's columns.

### Delivery

One pull request per part.

**Part 1, the list element: done.**
- The kernel's rectangle has `list` (`packages/kernel/src/pages.ts`), and `dataPage` repeats a list's contents for each row (`packages/kernel/src/data-pages.ts`), in Studio and when publishing.
- **Collection** in the canvas toolbar (`-components/editor/toolbar.tsx`) opens `CollectionPicker` (`-components/editor/collections/picker.tsx`). Picking a collection saves a page variable reading all its items (`allItemsSql` and `variableNameFrom` in `-utils/variables.ts`), then `addCollectionList` (`-utils/layers.ts`) adds a list named after the collection, with an item holding its title field and one more field. `placeCollection` in `-components/editor/form.tsx` ties these together and refuses a list that would pass `maximumPageNodes`.
- Tests: `apps/studio/test/collection-list.test.ts`, the kernel's data page tests, `packages/backend/test/site-data.integration.ts` (a published list) and `tests/e2e/collection-lists.spec.ts`.

Paths above under `-components` and `-utils` are in `apps/studio/src/routes/_studio/projects/`.

**Part 2, the list panel: implemented.**
- **The panel.** Selecting a list shows a List section in the inspector, above Layout. It names the collection and shows its fields as chips, each with its type's icon. In this part a chip can be clicked to add the field to the first item, as text (text, long text, number, date, choice), an image (image) or a button (link); part 3 makes them draggable.
- **Which items.** Sort by a field, ascending or descending; filters with plain conditions built from the field's type (`operatorsFor` in `packages/queries/src/flow/choices.ts`), such as "Featured is on" or "Date is after today"; and how many to show. These edit the list's variable through the query flow (`packages/queries/src/flow`, with `flowSql` writing the SQL) and save it with the page's variables. A variable whose query the flow cannot show keeps working, and the panel says it was written by hand and offers to open it in the query editor.
- **Layout.** Stack, row or grid. Stack and row are the rectangle's vertical and horizontal layout; grid is a new layout in the next page document version, with a number of columns, rendered as a CSS grid by the page renderer and collapsing to fewer columns in smaller size classes. Gap applies to all three.
- **States.** The list's Empty, Loading and Error states come from the action bar's states, as for any element with data; check they apply to a list and cover it in a test.
- **Sidebar.** Each collection under Data in the project sidebar can be dragged onto the canvas, which does what **Collection** does at the drop point.
- Tests: unit tests for the flow edits and grid layout, a renderer test for the grid, an integration test that a sorted, filtered and limited list publishes only those items in that order, and a browser test that picks fields, sorts, filters, limits, switches to a grid, saves and reloads. The publishing integration uses live items because browser fixtures start with development samples.

**Part 3, dragging fields.**
- Chips can be dragged from the panel. Dropping one on the canvas inside an item adds the element for its type there. Dropping it on a text, a button's label or an image puts the field where it lands: inside text at the caret position, on an image as its source, on a button as its label or its link.
- Text holds fields with words around them. Linked text already stores parts (`links.text` and `canvas/linked-words.tsx`); a text may now have several field parts. A field is one unit while editing: Backspace removes it whole, and clicking it opens its display options, such as a date's format. **+ Field** in the text's action bar and typing `/` while editing open the same chips.
- Fields dropped outside any list read the first item, as linked values do.
- Tests: unit tests for inserting, removing and formatting field parts, and the browser journey in **Done when** below.

## Sticky elements

An element can **stay in view** while its container scrolls past, at a set distance from the top.

- It is a third placement beside flowing and free: `{ mode: 'sticky', top }`. The element keeps its place in the stack, so nothing around it moves. This is a new page document version; older pages read unchanged.
- Placement can already differ by size class, so an element can stick on desktops and flow on phones. A size class also needs a way to return to flowing, which overrides cannot say today.
- In a row, an element as tall as the row has no room to move. A sticky element therefore hugs its content and aligns to the row's start.
- An element taller than the window would hide its own end. It is limited to the window's height and scrolls inside.
- The page renderer writes `position: sticky`, so published sites need no script. Preview scrolls the same way. While editing, the canvas shows the element in its place, marked as sticky.
- The inspector warns when an element cannot stick, such as when its container is no taller than it is.

## Theme import

Every import ends in the same place: the theme editor's **draft**, with a comparison to the current theme. Nothing is saved until the person saves, and the existing server checks run then. This is how **Randomize** works today.

Imported values fill the starter tokens by role (background, text, primary and so on), so pages already bound to them follow. Other values are added as new tokens. An import never removes a token, because pages may use it. The person can change which value goes to which role before applying.

1. **File:**
   - a theme exported from Texivora, so export comes with it;
   - design tokens in the W3C Design Tokens format;
   - a CSS file with custom properties, including shadcn and Tailwind themes with a dark version.
2. **Website address:**
   - The server fetches the page and its stylesheets and reads custom properties, then the most used colors, radii, spacing and text sizes.
   - It copies design values only: no content, images, logos or font files. Fonts map to the closest one Texivora offers, and the comparison says so.
   - A site that builds its styles with script may give little. The import says what it could not find instead of guessing.
   - The address comes from a person, so the fetch is restricted: https only, no private or internal addresses, redirects checked again, and limits on size, number of stylesheets and time. It needs design permission, is rate limited and audited, and fetched text is only ever parsed as data.
3. **Agent,** below.

Tests use stylesheets written for them, with light and dark colors that should arrive in the right roles without edits.

## Icon packs as plugins

Icons bring back the plugin system, with the simplest useful kind of plugin: one that only contains data. An icon pack runs no code, so it needs discovery, installation, versions and permissions without first solving how to isolate other people's code.

- **The plugin SDK gains contributions.** A plugin can declare what it adds to the builder, starting with `iconPack`. Our own packs use the same public contract as anyone else's.
- **The packs** use [Iconify](https://iconify.design)'s open format, which publishes icon sets as versioned packages with their license. Start with **Lucide** for interface icons and **Simple Icons** for brands. Check each license and its brand rules before offering a pack.
- **Installing** is per project, pins an exact version, and is an audited operation. An upgrade is always the owner's choice.
- **The builder** gains an icon element and a picker that searches the installed packs. An icon takes a size, a color or theme token, an action and an accessible name. Component props and data can fill it later.
- **Pages store** the pack and icon name. Studio loads icons when they are needed, not all at once.
- **Publishing** copies only the icons a page uses into the release as inline SVG. A release keeps working after a pack is upgraded or removed. Pack contents are checked when the pack is added and limited to drawing elements, so an icon can never carry script.
- **Removing** a pack that pages use is refused, with the list of pages, as deleting a theme token is.

Packs come from a catalog bundled with Texivora at first. Publishing plugins by other people, and plugins that run code, come later.

## Themes through an agent (MCP)

The long-term direction is a builder that someone's own agent can control fully, from outside or from a chat inside Studio, with their own model key. That is a later project. This step is the first part: an MCP server for themes only.

- **Tools:** list the projects the person can design in, read a theme, check a theme, and propose one. A proposal opens as a draft in the theme editor, where the person sees it and saves it. Saving directly is a separate permission, off by default.
- **Same operations.** The tools call the operations Studio uses, so permissions, revision checks, validation and audit are the same. Each call checks again that the person still has access.
- **Sign-in:** OAuth with a consent screen that names the agent and what it may do, and a list in Settings to revoke it. Better Auth, which Texivora already uses, has an MCP plugin for this. Its way of recognizing clients needs a network transport written for Cloudflare Workers, so this step starts with a small trial of it.
- **Audit** records which agent acted and for whom.

Pages, components and collections can be added to the same server later.

## Done when

- A browser journey adds a collection to a page, puts two of its fields in one text and one on its own, publishes it, and finds every item's values on the published page.
- A browser journey builds a page with a sticky column and cards filled from a collection, publishes it, and finds the real content on the published page.
- Publishing a changed item updates its card without touching the page.
- The sticky column stays in view on a desktop and flows on a phone.
- A theme imports from each kind of file and from a website address, and only a save changes the project.
- An installed pack's icon shows on the published page, and still does after the pack is upgraded.
- A site is served on a custom domain.
- Someone without access to the project is refused every import, installation and agent tool.

## Status

Step 1 and step 2 parts 1 and 2 are implemented. Continue with step 2 part 3, dragging fields into list items and editing linked text.

## Open questions

- Whether hover is one of an element's states or part of its appearance.
- Whether a link inside text is a property of a range of words, or the text is made of parts, as it already is for linked values.
- Whether pack contents live in R2 or in the deployed assets. Their size decides.
