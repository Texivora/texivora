# Static site essentials plan

What Studio still needs before someone can build, publish and host a complete static site with it: real collection data on published pages, sticky elements, theme import, icons, links inside text, hover designs and custom domains.

## Where things are today

| A static site needs                                | Today                                                                         | Step |
| -------------------------------------------------- | ----------------------------------------------------------------------------- | ---- |
| Lists of cards from a collection                   | A component can be filled from a variable                                     | Done |
| Connecting a styled component to collection data   | Named placeholders, query editing and field mapping                           | Done |
| Real content on published pages                    | Variables, links, states and lists show published live items and follow them  | Done |
| A page for unknown addresses and failures          | Each app has a Not found and an Error page, with a default design             | Done |
| A page that follows its address or the time        | Rendered when visited, for the parameters and dates its queries read          | Done |
| A page for each item, such as a post               | A page can be published once for each item of a collection                    | Done |
| A column that stays in view while the rest scrolls | An element flows or is placed freely                                          | 4    |
| An existing brand's colors and type                | Tokens are entered one by one in the theme editor                             | 5    |
| Icons                                              | Only the loading indicator has icons, and the asset library refuses SVG files | 6    |
| A link inside a sentence                           | Words selected in a text can be a link                                        | Done |
| Cards that change on hover                         | An element has a hover design beside its normal look                          | Done |
| The owner's own domain                             | Sites are served on `*.texivora.app`                                          | 8    |

A light and dark switch and tooltips need script on published pages, which they do not run. They wait. Until then a theme can follow the visitor's setting, and icons get an accessible name.

## Order

Each step is one or more stacked pull requests, each with tests, docs and a changeset.

1. **Fill a component from a variable.** Done. Step 5 of the [components plan](components.md): **Fill from**, matching props to columns, and one copy per row.
2. **Build a dynamic component,** below. Done. Variables, links, filled components and lists already publish from live items, and follow them when they change.
3. **Publish real data,** the rest of steps 6 and 7 of the [page data plan](page-data.md), whose decisions apply: pages with path parameters, such as `/posts/:slug`, filled from the item they name; loading on each request for variables that need it, in the sites Worker; required variables, so an item page with no item is Not found; each app's Not found and Error pages, served for unknown addresses and failures; and listing the releases that read a field before its values are erased. Development samples must never reach a published page.
4. **Sticky elements.**
5. **Theme import** from a file and from a website address.
6. **Icon packs**, the first installable plugins.
7. **Links inside text and hover designs.** Done.
8. **Custom domains,** [below](#custom-domains).
9. **Themes through an agent (MCP).**

Step 3's page for each item uses step 2's fields. Steps 4 to 7 do not depend on each other. Step 9 uses step 5's import and validation. Building a static site does not need it, so it can move up without changing the rest.

## Build a dynamic component

Draw a design with the normal canvas tools and choose **Make component**. Create named props inside that component and place them on the design wherever data belongs. A prop is a placeholder owned by its component. The placement determines the presentation and keeps the styling you set on the canvas. A prop name carries no type or presentation choices.

Select a copy and open **Connect data** in its floating action bar. Choose a collection or existing variable. Open the query editor there to filter, sort, limit or edit the full query, then map its result fields to the component's placeholders. Preview the same styled design with one result or repeat it for every row. An editor badge identifies dynamic data and repeated designs. Published output uses the saved query and mappings.

Scroll and sizing belong to the enclosing frame. A bounded frame can show its component copies in a scrollable area. Studio uses a bounded preview for repeated results so large queries remain practical to work with. Table, cards and dashboards can all be composed on the canvas using the same component, query and mapping tools.

### Delivery

1. **Component placeholders and data mapping.** Add props by name, choose their placement on the component design and connect a copy to a collection or variable. Expose the query editor and field mapping in the floating action bar. Keep saved typed props, existing fills and collection lists readable.
2. **Canvas usability.** Use one **Props** popover for shared definitions and copy values. Align the popovers with the top of the canvas action bar, support dropping a prop onto open space within the component, and let the designer hide extra rows on the editing canvas. Any bounded container can scroll its contents. Derive the expanded preview from available space in the follow-up.

Acceptance: design an event card, turn it into a component, place a named placeholder on an image, connect a collection from the floating action bar, filter and sort the query, and map the output. The same design and placement styles apply to every repeated result. Save, reload and publish the page with live rows.

## Sticky elements

An element can **stay in view** while its container scrolls past, at a set distance from the top.

- It is a setting on an element that flows, `sticky: { top }`. The element keeps its place in the stack, so nothing around it moves. This is a new page document version; older pages read unchanged.
- Placement can already differ by size class, so an element can stick on desktops and flow on phones. `sticky: false` lets it scroll away in one size class, and a row that is split on a smaller screen does so on its own.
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
   - The server fetches the page and its stylesheets and reads how the page's own text, headings, buttons and cards are drawn, then the custom properties its styles name.
   - It copies design values only: no content, images, logos or font files. Fonts map to the closest one Texivora offers, and the comparison says so.
   - A site that builds its styles with script may give little. The import says what it could not find instead of guessing.
   - The address comes from a person, so the fetch is restricted: https only, no private or internal addresses, redirects checked again, and limits on size, number of stylesheets and time. It needs design permission, is rate limited and audited, and fetched text is only ever parsed as data.
3. **Agent,** below.

Tests use stylesheets written for them, with light and dark colors that should arrive in the right roles without edits.

## Icon packs as plugins

Icons bring back the plugin system, with the simplest useful kind of plugin: one that only contains data. An icon pack runs no code, so it needs discovery, installation, versions and permissions without first solving how to isolate other people's code.

- **The plugin SDK gains plugin types.** A plugin is either `assets`, content for the builder, or a `feature`, something an app can do. Icons are the first kind of asset. Our own packs use the same public contract as anyone else's.
- **The packs** use [Iconify](https://iconify.design)'s open format, which publishes icon sets as versioned packages with their license. Start with **Lucide** for interface icons and **Simple Icons** for brands. Check each license and its brand rules before offering a pack.
- **Installing** is per project, pins an exact version, and is an audited operation. An upgrade is always the owner's choice.
- **The builder** gains an icon element and a picker that searches the installed packs. An icon takes a size, a color or theme token, an action and an accessible name. Component props and data can fill it later.
- **Pages store** the pack and icon name. Studio loads icons when they are needed, not all at once.
- **Publishing** copies only the icons a page uses into the release as inline SVG. A release keeps working after a pack is upgraded or removed. Pack contents are checked when the pack is added and limited to drawing elements, so an icon can never carry script.
- **Removing** a pack that pages use is refused, with the list of pages, as deleting a theme token is.

Packs come from a catalog bundled with Texivora at first. Publishing plugins by other people, and plugins that run code, come later.

## Custom domains

An owner connects a domain they own to a published site, such as `www.example.com`. The domain has to be valid, proven and connected, in that order, before anything is served on it.

A DNS record that points to us is not proof. People stop using a site and leave the record behind, and a stranger could then add that domain to their own project and take it over.

### Checks

1. **Valid.** Checked in the form and again on the server.
   - A public domain name. IP addresses, wildcards, ports, paths, local names and our own domains are refused.
   - Not a public suffix, such as `co.uk` or `github.io`, which nobody can own. `tldts` knows the list, including suffixes that services run.
   - Stored in lower case and in its ASCII form, so one domain cannot be added under two spellings.
2. **Proven.** The owner adds one CNAME record, from the domain to `<code>.<our host>`, where the code is random and for this claim only. Domains without `www`, and providers that hide the CNAME, use a TXT record at `_texivora.<registered domain>` with `texivora-verify=<code>` as well.
   - The code belongs to one site's claim on one domain, so it proves nothing for another project.
   - The server looks the record up itself, over HTTPS, with two public resolvers that both have to find it. The browser never reports a result.
   - Until then nothing is served and Cloudflare is not asked for anything.
   - Entering a domain reserves nothing. Several projects can have an unproven claim, and the first to prove it gets the domain.
3. **Connected.** The server registers the proven domain as a Cloudflare custom hostname on the sites zone. The same CNAME already points at us, and Cloudflare issues and renews the certificate. The domain is live once Cloudflare reports both the hostname and its certificate as active.

### Keeping it true

Domains expire and are sold, so a live domain is checked again about once a day.

- **A lookup that fails is not a missing record.** Only an answer without the code counts, so an outage of a resolver takes no site down.
- **A missing code** marks the domain as failing and warns the owner. It is still served for a grace period of a few days, so an owner who removed the code by mistake has time to put it back. After that it stops being served, and its hostname and certificate are removed. The grace period ends at once when another project proves the domain.
- **A new owner** proves the domain with their own code. It moves to their project once the old code is gone from DNS. Moving happens in this order, so the previous owner's site is never shown on the domain once someone else has proven it: one database write takes the domain from the old project, which stops serving it, and gives it to the new one as `connecting`; the old hostname is then removed from Cloudflare; and only after that is a new one asked for and served. Until it is live, the domain shows no site.
- **Removing** a domain, or deleting its app, project or workspace, removes its hostname and certificate too. Unpublishing only stops serving it.

### Parts

- **`site_domains` table:** the domain, its site, code, status (`unproven`, `connecting`, `live`, `failing`), Cloudflare hostname ID, and when it was last checked and is next due. A unique index over proven rows lets one project hold a domain, even when two prove it at the same moment.
- **Backend service:** add, check, list and remove. Only someone who can manage the project may add, check or remove. Changes are audited, checks are rate limited, and a project can have a limited number of domains.
- **Two adapters,** one for DNS lookups and one for Cloudflare's API, each with a stand-in for tests and local development.
- **The scheduled job** that Studio already runs every minute takes the few domains that are due: often while one is being set up, daily once it is live. Removing a hostname is retried from there too, so none is left behind when Cloudflare cannot be reached.
- **The sites Worker** looks for a live domain when the host is not one of ours, and serves its site. Unknown hosts still get Site not found. Version addresses stay on our own domain.
- **Studio:** a **Domains** page for the site with the one record to add, in the words of the owner's DNS provider, and what is still missing in plain words. Studio looks for the record by itself. The record has to stay, and Studio says so.

### Limits

- `example.com` without `www` needs a DNS provider that flattens CNAME records or has ALIAS records. Cloudflare's own answer to this is for Enterprise plans. Studio suggests `www` and explains why.
- Cloudflare includes a number of hostnames and charges $0.10 for each further one. Check the current plan before launch.
- A domain whose DNS is already on Cloudflare behaves differently from others. Cloudflare recommends the `*/*` Worker route for it. Try one such domain before calling this done.

### Delivery

1. **Claim and prove** (done): the table, validation, DNS lookups, the service and its rules.
2. **Connect and serve** (done): the Cloudflare adapter, the scheduled checks and the sites Worker.
3. **Studio** (done): the site's Domains page, which Publish links to.
4. **Production,** by an operator, with the steps in [operations](../docs/operations.md#custom-domains). The route and the host that domains point at are in the configuration. What is left is to turn on custom hostnames for the sites zone, store its ID and an API token limited to it as Studio secrets, and try real domains, on Cloudflare and elsewhere. Until then Studio leaves custom domains out.

Tests cover: refused names and suffixes; another project's code; two projects proving at once; a failed lookup compared with a missing code; the grace period; a domain changing hands during the grace period, which stops the old site before the new one is live; someone without permission; and that an unproven or removed domain is never served.

## Themes through an agent (MCP)

The long-term direction is a builder that someone's own agent can control fully, from outside or from a chat inside Studio, with their own model key. That is a later project. This step is the first part: an MCP server for themes only.

- **Tools:** list the projects the person can design in, read a theme, check a theme, and propose one. A proposal opens as a draft in the theme editor, where the person sees it and saves it. Saving directly is a separate permission, off by default.
- **Same operations.** The tools call the operations Studio uses, so permissions, revision checks, validation and audit are the same. Each call checks again that the person still has access.
- **Sign-in:** OAuth with a consent screen that names the agent and what it may do, and a list in Settings to revoke it. Better Auth, which Texivora already uses, has an MCP plugin for this. Its way of recognizing clients needs a network transport written for Cloudflare Workers, so this step starts with a small trial of it.
- **Audit** records which agent acted and for whom.

Pages, components and collections can be added to the same server later.

## Done when

- A browser journey creates a component with named placeholders, connects and fine-tunes a collection query, maps the results, and publishes the repeated design with live rows.
- A browser journey builds a page with a sticky column and cards filled from a collection, publishes it, and finds the real content on the published page.
- Publishing a changed item updates its card without touching the page.
- The sticky column stays in view on a desktop and flows on a phone.
- A theme imports from each kind of file and from a website address, and only a save changes the project.
- An installed pack's icon shows on the published page, and still does after the pack is upgraded.
- A site is served on a custom domain that its owner proved, and stops being served there once the proof is gone.
- Someone without access to the project is refused every import, installation and agent tool.

## Status

Steps 1 and 2 are done. PR #183 contains the component-first workflow, field mapping and scrolling frames. The editor has a canvas action bar panel for props, canvas-only row collapsing and container scrolling, and Preview fills the window as the published page does, with enough rows to fill a tall frame. Step 3 is done: a page can be published once for each item of a collection, and lists link to those pages. Each app has a Not found and an Error page, and lists of copies set how many share a line, how many lines show and what happens to the rest. Pages that read search parameters or the time load on each request. Erasing a removed field's values first lists the releases that use it. Step 4 is done: an element in a stack can stay in view. Step 5 is done: a theme can be exported, and imported from each kind of file or from a website address. Step 6 is in progress: the plugin SDK describes icon packs, a project can install and remove Lucide and Simple Icons, and their icons can be searched, placed on pages and published. A pack that pages or components use cannot be removed. Upgrades are what is left of it, and wait until a pack has a newer version. Step 7 is done: words of a text can be links, and an element can change on hover. Step 8 is in progress: the server can claim a domain, prove who owns it, connect it and serve a site on it, and Studio offers it on the site's Domains page. The production setup is left.
