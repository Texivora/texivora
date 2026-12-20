# Static site essentials plan

What Studio still needs before someone can build, publish and host a complete static site with it: real collection data on published pages, sticky elements, theme import, icons, links inside text, hover designs and custom domains.

## Where things are today

| A static site needs                                | Today                                                                         | Step |
| -------------------------------------------------- | ----------------------------------------------------------------------------- | ---- |
| Lists of cards from a collection                   | A component can be filled from a variable                                     | Done |
| Real content on published pages                    | Variables, links, states and lists show published live items and follow them  | Done |
| A page for each item, such as a post               | A page that reads its address shows its own content                           | 2    |
| A column that stays in view while the rest scrolls | An element flows or is placed freely                                          | 3    |
| An existing brand's colors and type                | Tokens are entered one by one in the theme editor                             | 4    |
| Icons                                              | Only the loading indicator has icons, and the asset library refuses SVG files | 5    |
| A link inside a sentence                           | A whole text element links, not some of its words                             | 6    |
| Cards that change on hover                         | No hover design                                                               | 6    |
| The owner's own domain                             | Sites are served on `*.texivora.app`                                          | 7    |

A light and dark switch and tooltips need script on published pages, which they do not run. They wait. Until then a theme can follow the visitor's setting, and icons get an accessible name.

## Order

Each step is one or more stacked pull requests, each with tests, docs and a changeset.

1. **Fill a component from a variable.** Done. Step 5 of the [components plan](components.md): **Fill from**, matching props to columns, and one copy per row.
2. **Publish real data.** Step 7 of the [page data plan](page-data.md), starting with variables, links and filled components rendered from published live items, and rendered again when those change. That first part is done. Pages with path parameters, per-request loading and listing the releases that read a field before its values are erased follow. Development samples must never reach a published page.
3. **Sticky elements.**
4. **Theme import** from a file and from a website address.
5. **Icon packs**, the first installable plugins.
6. **Links inside text and hover designs.**
7. **Custom domains.**
8. **Themes through an agent (MCP).**

Steps 3 to 6 do not depend on each other. Step 8 uses step 4's import and validation. Building a static site does not need it, so it can move up without changing the rest.

## Sticky elements

An element can **stay in view** while its container scrolls past, at a set distance from the top.

- It is a third placement beside flowing and free: `{ mode: 'sticky', top }`. The element keeps its place in the stack, so nothing around it moves. This is document version 15; version 14 pages read unchanged.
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

- A browser journey builds a page with a sticky column and cards filled from a collection, publishes it, and finds the real content on the published page.
- Publishing a changed item updates its card without touching the page.
- The sticky column stays in view on a desktop and flows on a phone.
- A theme imports from each kind of file and from a website address, and only a save changes the project.
- An installed pack's icon shows on the published page, and still does after the pack is upgraded.
- A site is served on a custom domain.
- Someone without access to the project is refused every import, installation and agent tool.

## Open questions

- Whether hover is one of an element's states or part of its appearance.
- Whether a link inside text is a property of a range of words, or the text is made of parts, as it already is for linked values.
- Whether pack contents live in R2 or in the deployed assets. Their size decides.
