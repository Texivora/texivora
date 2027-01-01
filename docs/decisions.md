# Decision register

## 2027-01-01 — Bundled plugin installations pin release contents

- **New installs record the digest of their release snapshot.** The pin covers the plugin ID, release contract and saved element actions. Studio and site publishing look up the installed version and digest together, so a different snapshot cannot supply its actions.
- **Existing installations keep their version-only pins.** The saved release history still resolves those pins, with no data migration or automatic upgrade.

## 2027-01-01 — Project Plugins opens with categories

- **Categories filter one catalog.** The project shows all available plugins below the category cards. Each group has a route and narrows the same list. All plugins clears the category while keeping the other filters and search.
- **Filters describe the catalog.** Built-in is a source filter. Author, installation and available updates are filters too. The project keeps the same visibility and installation permissions.

## 2026-12-31 — All tests run once, right before a release

Most pull requests ran nearly every browser test, because a changed file that no test claimed started all of them. `main` then reused that result.

- **A pull request runs only the tests that its changes affect.** A file that no browser test claims runs a few basics: signing in, editing and publishing.
- **`main` runs all tests before it releases,** and stops there when one fails. The catch is that such a fault shows after the merge instead of before it. It still never reaches anyone.
- **Results of a pull request are no longer reused,** so there is one rule instead of several about when they count.

## 2026-12-31 — CI runs the slow checks, and a push only the quick ones

A push ran everything that CI runs, because CI cost money. The repository is public now, so its machines are free. The same checks take about four minutes there, beside each other, and a quarter of an hour or more on one computer, where each checkout also waits for the others.

- **A push checks formatting, lint, types and unit tests.** Builds, integration tests and browser tests run in CI. The catch is that a fault in those shows a few minutes after the push instead of before it.
- **Stacked pull requests are checked in CI again,** because nothing else runs their slow checks now. Each is compared with the one below it, so `main` doesn't take that for its own checks.
- **Heavy checks on one computer still take turns.** There are far fewer of them.

## 2026-12-31 — Links can show what they say about themselves

- **Link preview gives values, and is not a kind of card.** Its title, description, site name, image and icon can go wherever a value can, also in a rule of Conditions: the picture of an item, and otherwise the one of its link.
- **A plugin asks, and its server answers.** What a value shows is still worked out without waiting, in Studio and when a site is made. If something isn't known, it is asked and the page is drawn again. The editor and the backend don't know what is asked.
- **Answers are kept,** so a site doesn't change or lose a picture because another site did. Publishing asks again after an hour, and keeps the last answer if there is no new one.
- **Images are copied into the project,** so visitors never load anything from the other site. The library doesn't list them, as nobody chose them.

## 2026-12-31 — Heavy checks take turns

Several agents can work on the project at once, each in a checkout of its own. Two sets of checks together need more memory than most computers have, and browser tests then fail only because they run out of time.

- **One checkout runs heavy checks at a time.** The others wait and start by themselves. This covers type checks in the commit hook, the push hook and browser tests.
- **The scripts decide, not the agents.** An agent can forget to ask, and two can ask at the same moment.
- **The turn is a port, not a file.** The system frees it however a check ends, so a crash never blocks the others.

## 2026-12-31 — Plugins can give texts and images, and decide what shows

- **Every element takes values the way that elements of plugins do,** with the same list to choose from and the same dock. A rule about a text is set up like a rule about a link card.
- **In a text, such a value is a piece among the words,** as a field is. It can also be the whole text.
- **Only the value yes shows an element.** Nothing, an empty field and any other value hide it, and one that is hidden by hand stays hidden.
- **When nothing can tell whether an element shows, the page can't be published.** Leaving it out could break a page without a word, and showing it could show what someone meant to hide.
- **Hiding is not a permission.** What is hidden is not in the site's files, but anyone who can read the data still can. What people may see is decided elsewhere.
- **The page format got only new optional fields,** so it kept its version.

## 2026-12-31 — Plugins can give values, and conditions are one of them

- **What shows when something is empty is not fixed.** Whoever designs it makes rules, and the first true one decides. An option of the link card would only have served the link card.
- **The editor has a placeholder for where values come from,** and knows no plugin that uses it. The page keeps the plugin, its settings and the values it looks at. Those are named apart from the settings, so the kernel can find each field and prop without knowing the plugin.
- **A value can look at others that plugins give,** up to four deep.
- **What a plugin gives is final, also when that is nothing.** Only an empty field leaves the element its own value.
- **It is set up in the dock below the page,** where queries are, so the page stays in view. The page follows each change, and keeps what it had while a rule isn't finished.
- **It runs where the page is made:** in Studio while someone edits, and on its server when it publishes and when items change. Sites run no plugins, so a page made for each visit can't have such a value yet.

## 2026-12-31 — What plugins draw can show data

- **Each value can come from a field or from a prop of the component it is in,** as texts and images do. One element then shows every item of a list.
- **Where the data is empty, the element's own value shows,** or nothing if it has none.
- **It is drawn once the data is in place.** Studio does so while someone edits, and its server when it publishes and when items change. Sites run no code of plugins, so a page whose data depends on the visit can't have such an element, and publishing says so.

## 2026-12-31 — What plugins draw can show images of the library

- **The page keeps which image it is,** as it does for its own image elements. So publishing copies it, and the library knows that it is used, with nothing new for either.
- **A plugin says which of its values is an image** and gets an address to draw. It can't be given one of another website, which would then see who visits the page.
- **An image that is gone is left out,** and the rest of the element stays.

## 2026-12-31 — Assets shows where images are used

- **An image and what uses it belong together.** Each one names its place, such as an item of a collection, and leads there. So the library is no list apart from the content.
- **Where images are used is worked out when someone looks,** and not kept in a table. A table would have to follow every way to save something, and one that is missed calls an image unused that isn't.
- **An image is only called unused when everything was checked.** If a plugin gives no answer, Studio says so and lists none as unused. A place that someone can't see still counts, and only that is told.
- **What is used can't be deleted,** which now includes items, components, variables and drafts. Before, an item was left with a missing image. A live site has its own copies, so it only shows as a use.
- **The filter and order are in the address of the Assets screen, but not of the image picker.** That one opens over a page or an item, whose address is theirs.

## 2026-12-31 — A component is edited as it looks in use

- **It shows what a copy has,** the first one on the page it was opened from. An empty picture and a default title say little about how a design looks, and give it other proportions.
- **A sample value still comes first,** as someone chose it for this. Without a copy, the defaults show as before.
- **Its contents decide how tall it is,** also while it is edited. Only the browser knows how tall text is.

## 2026-12-31 — Tools of a project can add and change items

- **The core gives plugins the items of a project,** and the Collections plugin offers them to tools. So any plugin on the server can use them, with the access of whoever asks.
- **It is the same save as in Studio,** with the same checks. Studio, drafts and tools can't come to differ in what an item may have.
- **An item is saved together with the other steps of its tool,** or not at all. Showing it on sites is a part of the same save.
- **Values go by the names of the fields,** as agents read those. What they get wrong is refused with the names there are, so they can try again.

## 2026-12-31 — People who only change content have their own sidebar

- **It lists what they change,** which is pages, collections and files. The apps and the Backend around those mean nothing to them.
- **The Sidebar plugin has a placeholder for it** and draws the groups. What is in a group comes from the plugin that has it, so a new kind of content needs no change there.
- **Each entry opens the screen that is already there.** One screen with all of them would need a second version of each.

## 2026-12-31 — What a page says is changed apart from its design

- **It is an action of its own,** which the usual Editor role has, along with images. So a client can do all of what a site says and shows, and can't break how it looks.
- **Studio never sends the page back,** only which words and images are new. The server puts them in the page it has, so nothing else can change, whoever asks.
- **The designer marks nothing.** Every text and image of a page is in the form, under the names that elements have. Locked and hidden ones aren't.
- **A link keeps where it leads.** Its words are a field of their own, and can't be empty.
- **What two people write is not merged.** A save on an older version is refused, and Studio then puts what someone wrote on top of the newest one.

## 2026-12-31 — Files are shown as cards

- **An opener supplies the file icon.** Files draws it through the Icon plugin and uses a generic file icon when there is no opener.
- **Preloading does not report unsaved edits.** The viewer receives an optional `onEdited` callback, which Files supplies when the file is open. This fixes the preload error for PDFs and other file types without a data migration.
- **Plugin screens use the shared React Layout project pane.** The host renders the header and content in both the loaded and loading states. A plugin places controls in the header through `ScreenActions` and can contribute their loading versions through `loadingActions`. Loading contributions receive the current address and open item, and the host applies project permissions before drawing them.

## 2026-12-31 — LaTeX is a plugin that uses Files

- **Files knows nothing of LaTeX.** The plugin puts its button beside an open `.tex` file, and reads and saves files the way any other plugin can: with the access of whoever asks.
- **The core makes the PDF, for any plugin that asks on the server.** So the plugin has no binding, and the limit of 60 an hour counts for all of them.
- **A tool has it as a step of its own.** What it makes is only kept when a later step saves it, so the owner decides where the PDF goes.
- **A file belongs to one plugin.** When a step takes a file that another plugin has, it gets a copy. A plugin without tables keeps none, as nothing would remove them.
- **It is made of what is saved.** The button waits until what someone typed is saved, as it opens the PDF instead.
- **A file goes to another plugin only for someone who can open it.** People see the ID of a file also when they can't, so the ID alone gives nothing. What an agent uploads for the same use of a tool goes on without that.
- **A step can't read what an earlier step changes.** Everything is saved at the end, so it would work with what was there before. The tool says so and changes nothing.

## 2026-12-31 — LaTeX runs in a Worker of its own

- **It is apart from Studio.** Studio's deploys need no Docker, and what runs LaTeX has no access to anything of Studio.
- **Each document has a container of its own,** because nobody checks a document before LaTeX runs it. Starting one takes a moment each time, and is the only boundary that Cloudflare gives.
- **Cloudflare runs the command in the container.** The image has a script and no server.
- **It is deployed only when it changes,** as its image takes minutes to make.

## 2026-12-31 — What a plugin does for a draft stays there until it is done

An accepted action left the draft before it ran. When Studio was cut off meanwhile, nothing was done and nothing was left to accept again.

- **It stays in the draft, marked as started,** and leaves once the plugin has answered.
- **A person can retry an unanswered action** after five minutes. The previous attempt loses permission to save changes when the retry starts. A successful action is recorded in review history in the same database commit that removes it from the draft.
- **Only a person can do that.** Nobody but them can tell whether it was done already, so the draft asks them to look, and agents leave it alone.

## 2026-12-31 — A tool can wait until someone accepts it

- **The owner chooses it for each tool.** Without it, what a tool changes is saved at once.
- **Texivora keeps what waits, and not the plugin that has the tools.** So accepting is nothing that an agent or another plugin can ask for.
- **Whoever accepts it does it.** It runs with their access, and only people who can use the tool see what waits.
- **They see all that it will do,** with every text in full and the files to download.
- **Nobody accepts something else than the agent asked for.** If the tool changed since, it can only be discarded.
- **What someone accepts is what they saw.** The steps that look something up are done when someone looks at it, and accepting uses what those gave. If they give something else by then, the person looks at it again.
- **The bell tells the person whose agent it is.** What waits for others is on the screen of the tools.
- **It waits for a week.** What an agent uploaded for it stays a day longer than that.

## 2026-12-31 — A project has an MCP server of its own

- **A tool is a list of steps, each a query or an action of a plugin.** So whatever a plugin can do, a tool can do, and neither has to know the other.
- **It is a server apart from Texivora's own.** An agent that connects to one project sees its tools and nothing else, and has a permission that opens nothing else.
- **An agent can do what its person can.** A tool gives nobody more than their role does. Someone who can't do one of its steps doesn't get the tool.
- **Only the owner makes and changes tools.** A tool runs with the access of whoever's agent uses it, so someone else could do through the owner's agent what they can't do themselves.
- **All steps are saved together or not at all.** What each one writes is held until the last one is done. A step can't use what an earlier one gives only after saving, and says so. So a tool looks things up before it changes anything, and can't be saved the other way around.
- **A tool saves at once.** The owner chose its steps, and the person who connects an agent is told.
- **The bytes of a file don't go through the model.** The agent uploads them from its shell with a pass for that one action.
- **Each file input can have allowed files.** Its owner can choose PDFs, images or text files, or enter filename extensions such as `.tex`. Leaving the choice blank keeps the same upload behavior for existing tools. The agent sees the selection before it uploads. The server checks the file at upload and only accepts an upload checked for that project, tool, input and current selection when the tool runs.

## 2026-12-31 — Every file opens fast, in the same viewer

- **One viewer is for every type.** The Viewer plugin has the area, the bar, the zoom, and what shows while a file loads or can't be shown. A plugin for another type uses the same parts and brings only what draws that type.
- **A file loads when someone is about to open it.** Files gets its content once the pointer or the keyboard is on it, up to 5 MB, and the plugin that will show it loads its code.
- **The browser keeps what is in a file, and still asks each time.** The answer to that is short, and someone who lost access gets nothing.
- **Nothing that shows goes away while something new is made.** A page of a PDF stays, stretched, until it is there in the new size, and text can be edited while it is saved.
- **The text of a PDF is put together outside the page.** PDF.js adds and measures it piece by piece, and the browser laid out all of Studio again for each one.
- **An uploaded file takes room only once it is used.** It waits for a while apart from the others, so uploads that were refused can't fill a project. The schedule of Studio's Worker removes what is left after that.

## 2026-12-30 — Notifications are plugins

- **Something that happened is told to the core, and a plugin shows it.** Any plugin can tell it with `notify`. How it looks, and where, is up to the plugin that fills the place for it.
- **Without that plugin, Studio shows plain notices.** They are what says that a plugin failed, so they can't depend on one.
- **The bell is a plugin of its own.** A mistake in its list then leaves the notices, and the other way around.
- **It is made of the Button, Popover and Icon plugins.** Button and Popover are for all of Studio, and replace its own ones over time.
- **A popover closes when someone follows a link in it.** What the link leads to is behind it.

## 2026-12-30 — A plugin that fails is turned off by itself, and says why

- **It is tried three more times first,** by the plugin SDK, as what failed can be over by then. After that this browser goes on without it, so the rest of Studio keeps working.
- **The notice says what failed and how often,** and offers Reinstall, which draws the plugin again. The error itself is under Technical details, as most people have no use for it.
- **There is one notice, however many plugins fail,** so they never cover the page.
- **A plugin whose code did not load stays on.** Nothing is wrong with it, so the notice offers Refresh.
- **A new version of Studio tries it again.** The failure can be fixed in it, and nobody would think of turning the plugin on.
- **Only the plugin that failed is turned off.** Others can use it, and nothing is wrong with them.
- **Refresh asks first when a form has changes,** as nothing else keeps those.
- **Without its layout, Studio shows the page they are on,** with its controls and the sidebar of the project, below one bar that says so. This replaces the recovery screen there.
- **The recovery screen starts with what failed.** The list of all plugins is for a problem that Studio did not notice, so it is closed until someone asks for it.

## 2026-12-30 — The repository is public

- **GitHub's own machines cost nothing for a public repository,** so every check runs on them. The included minutes were used up twice this month, and checks were split between GitHub and Blacksmith for it.
- **Its whole history was searched for secrets first.** GitHub now refuses a push that has one.
- **The checks of someone from outside start only once we allow it.** They never get a secret.

## 2026-12-30 — A project has files of any type

- **Files knows no type.** Other plugins say which types they show or edit, and more than one can be for the same type. So a new kind of file, or a full editor for one, needs no change in Files or in Studio.
- **Replacing keeps the address and the version before it.** A link to a file keeps working, and nobody has to keep copies.
- **A file on the site is live at once, without a release.** It is replaced far more often than a page, and a release would put unfinished pages live with it. Going back is done with the versions of the file.
- **An uploaded file never runs on Studio's address.** Studio hands it out as data that a browser doesn't open. A site opens only images, PDFs and plain text, and downloads the rest.
- **The sites Worker reads the bucket with private files.** It asks the database first, which lists only the files that are on a site.

## 2026-12-30 — What a site has opens inside Publish

- **Domains, Redirects, SEO and Releases open in place, one at a time.** Each was a link that left the page someone was working on, often for one small change. Each still has its own screen, which it can open in a new tab.
- **They are the same components as on their screens.** So nothing can be done in one place and not in the other. Releases is the exception: Publish lists the last five, and the screen has all of them with a preview.
- **What a plugin adds to a site opens there too.** Publish knows only its title, its summary and its view.

## 2026-12-30 — The landing page shows one working product beside its text

- **The picture is the product.** A screenshot goes out of date, and the demo was a section of its own below it. Now one small model of Studio opens the page, stays in view and plays what the text says.
- **It is made of the UI plugins.** `PluginHost` of the plugin SDK draws them without Studio, so the sidebar and the cards of the features are the real ones and change with them.
- **Without the space or the motion, nothing is lost.** On small screens and with reduced motion, each part has its own model with the result below its text.

## 2026-12-30 — A site keeps the addresses it had

- **An address that a site left stays its own, and sends visitors on.** Otherwise somebody else could take it, and with it every link that people have shared.
- **It keeps the last ten.** Without an end, one site could keep any number of names from everybody else.
- **Changing it is not part of publishing.** It has its own permission and its own entry in Activity, and works at once, without a new release.

## 2026-12-30 — A theme that someone accepts stays the agent's in Activity

- **The save says which proposal it is from.** Someone can take only some of the changes, or save them later with their own, and the entry still names the agent. It shows what was saved, and not what was proposed.
- **A proposal that is gone doesn't stop a save.** The person has the changes in front of them. It is then a save like any other, as nothing says any more who proposed it.
- **Images of discarded drafts are kept as long as the draft.** Otherwise, someone who looks back at it finds empty places. They stay out of the library, and only that person can open them.

## 2026-12-30 — Recovering is an ordinary save

- **It saves as a person does.** Permissions, locks and hidden parts are checked where they always are, and it shows in Activity like any other change, so it can be recovered too.
- **It never deletes.** Before an entry, something that it added was not there. Recovering that moment leaves it alone, as someone can have built on it since.
- **A page that is deleted can be recovered where it says so.** The audit now says which page was deleted (`audit_events.resource_id`), so that entry opens with the page as it was, and older entries know that it was gone then.
- **One thing that can't be recovered stops no other.** The person is told which one, and why. A page's address can be taken by now, or pages can use a token that an older theme lacks.
- **Discarded drafts can't be recovered.** What they held never was the project's, and what it was made from has changed since.

## 2026-12-30 — An entry shows only its own change, before and after

- **Both sides are the app at the same moment.** Only what the entry changed differs between them, so a change that someone else saved meanwhile doesn't show as part of it.
- **What changed and how it looked are read apart.** A page can use something that is gone since and can't be drawn any more. The entry then still says what changed.
- **Everyone finds only what they could find elsewhere.** Knowing which page changed takes what the list of pages takes, and seeing it before and after takes editing pages. An item is named only for who edits items, as nobody else sees one that was never published.
- **Changes to data are not drawn.** Only pages, components, variables and the theme keep their versions.

## 2026-12-30 — Activity reads what is saved already

It was called History at first. Activity says better that it is about what people and agents did, and not about versions of one thing.

- **It keeps no list of its own.** Saved pages, components, themes, variables and releases already say who saved them and when, and the audit has the rest. So it shows what happened before it was there, too.
- **A draft is one entry.** The pages it saved, and what accepting it did, are not listed a second time.
- **It is for people who can change something in the project.** It names pages, which viewers are not told about. Someone who can't see a page doesn't find it there, and discarded drafts are only for the person they were for.
- **Who can open a project is not in it.** Invitations, roles and what the Permissions plugin does stay in the audit.

## 2026-12-30 — Drafts are kept once someone decided on them

- **They are copied, and the draft itself still goes.** Everything that opens, changes or lists drafts stays as it is, and a draft that is accepted in parts gets an entry for each time.
- **What the project remembers anyway is not kept twice.** Pages, components, the theme and variables have all of their revisions, so an entry only names the one it became. Items, collections, redirects and names have none, so it keeps what was there.
- **Discarded drafts are for one person and for 30 days.** Nobody else saw them, and most are never opened again. Accepted ones stay, as the history of the project.

## 2026-12-30 — Our plugins are defined in steps

- **What all of our plugins have is said once.** `@texivora/define-plugin` has one base with Texivora as the author, made with `createDefinePlugin` of the plugin SDK. `defineFeaturePlugin` and `defineUiPlugin` are made from it with its `extend`, and our plugins use those. Each step wins over the one before it. Developers can make their own in the same way.
- **The base takes `data-*` attributes.** A component refuses what it does not know, and developer tools put such an attribute on every element, which broke Studio in development. A plugin can still refuse them.
- **It is a package, and not a plugin,** because it adds nothing to Studio and only exists while plugins are defined.
- **Icon packs keep using the SDK's own.** Others made the icons, and each pack says who.

## 2026-12-30 — Agents can do what plugins do

- **A plugin defines its queries and actions once, for people and agents.** Agents get three tools: one lists what the plugins of a project offer, one asks a query, and one adds an action to a draft. A new plugin needs nothing else for them.
- **An action waits in the draft like any other change.** It is done after everything else in the draft is saved, so it can use an image that comes with it. Where the person lets agents save their work, `apply_draft` does it, unless someone used the same plugin in the project since. Only the plugin knows what an action replaces, so the person then decides.
- **The checks are those of people.** The action runs as the person, with the same permissions and the same record of who did it. What decides who can do what is not offered to agents at all.
- **Nothing is done twice.** An action leaves the draft before it starts. One that fails comes back, with the reason.
- **SEO shows what Home shows.** Home can have its own title, description and share image, and the preview of the site left that out.

## 2026-12-30 — What a project has besides its pages is in one menu

- **The sidebar keeps what people work on: pages, components and data.** Theme, Assets, Plugins and the screens of a site are in the menu beside the project's name, which leaves room for long lists of pages.
- **Releases, Domains, Redirects and SEO each have an entry and a tab of their own.** They were tabs inside the screen Releases, where nobody looked for SEO.
- **The menu is a part of the Sidebar plugin.** Other plugins still add their entries to it, and a screen of a site brings its own icon.

## 2026-12-30 — One row for everything that someone can change

- **Settings, SEO, Fonts, roles and the right sidebar use the same action row.** Each had its own, so spacing, text sizes and the place of buttons differed.
- **It has three places: a title, a description and an action.** Only the title is needed. A row with only a title, which is then muted, says that a list is empty.
- **A small one is for the right sidebar,** where the action stays beside the title and the description goes below both. A longer text can have a line of its own there.
- **A page says where its search title, description and share image come from.** One of its own has a button that inherits the site's again, which emptying the field did without saying so.

## 2026-12-30 — A merge is released and deployed once, in one run

- **The version pull request stays, without checks of its own.** It adds only versions and notes to what the run just tested, so the same run merges it. Before, its checks and those of its merge ran after each other and found nothing.
- **Everything is deployed once, with its new version.** It used to be deployed after the merge and again after the version pull request.
- **Nothing untested is released.** The merge is refused when `main` moved on, and a version pull request that changes anything else still gets a run.
- **One machine deploys all apps,** Studio first and then the other two together, because getting a machine ready takes longer than deploying.
- **A merge doesn't repeat checks that passed for the same files.** It relies on a run that left nothing out, and tests again when it can't tell. The versions of an earlier release, which only `main` has, don't count as other files.
- **The notes of several versions are written in one request.** Asked for one by one they ran out of time, and most said only "Fixes and improvements". Those are written again with the next releases, a few at a time, as a free model refuses more. The run says why a request failed.

## 2026-12-30 — Releasing takes as long for a large stack as for a small one

- **Every version keeps its tag and its GitHub release.** A stack of 35 pull requests made 445 of them, and creating those one by one held back the deploy for 15 minutes.
- **Releases are created by a workflow of their own.** The tags are pushed at once before the deploy, and nothing waits for the releases.
- **They are made as fast as GitHub allows,** beside each other for different projects, and oldest first for each one. A run that stops is continued by the next one.
- **A version pull request runs no tests again.** It also changes `apps/studio/release-notes.json`, which didn't count as release metadata, so each release ran every test two more times.

## 2026-12-30 — Plugins bring elements for pages

- **Editor has a placeholder `elements`.** A plugin puts a component of a UI plugin in it, with the props it starts with. **Elements** on the canvas lists them, and the first two are Badge and Callout.
- **The page keeps the plugin, the props and the CSS, and never the HTML.** A UI plugin is one component, so its name and author say which one it is. This is what a code editor needs later.
- **Only what a UI plugin says it draws can be on a page.** A site runs no code of a plugin, so a component without `render` is not offered.
- **What people can change follows from the props.** Text, numbers, switches and choices get a control, and each part has its own CSS. A prop that takes code gets none.
- **CSS is checked as the SDK checks it for a plugin.** It reaches only its own part and loads no files.
- **A release keeps what was drawn.** A later version of the plugin changes a site when it is published again, and not before.
- **An element stays when its plugin is gone.** Studio says so, the page can still be saved, and publishing is refused until the element is removed.
- **The colors and corners are those of the project's theme.** The names that UI plugins use for them, such as `--primary`, get the values of the theme on a page.
- **Only plugins that come with Texivora can bring elements for now.** Placing other elements inside a component of a plugin is left for later.

## 2026-12-30 — The tools of the canvas come from plugins

- **Editor has a placeholder `canvasTools`.** The toolbar itself only has Preview, which is about the canvas and not about what is on it.
- **A tool brings its button and its key,** so turning it off takes both away.
- **They are in the order that their plugin lists them,** as people know where each one is.
- **Studio's own tools are one plugin inside Studio** (`apps/studio/src/plugins/canvas-tools`), and get the canvas from the editor around them. How a plugin from elsewhere puts something on the page comes with the elements that plugins bring.

## 2026-12-30 — The pages of the settings come from plugins

- **Studio's plugin has a placeholder `settingsPages`.** A page brings its name, one sentence, an icon and what it shows. The settings draw the link, the title and the breadcrumb, the same for each.
- **The key of a page is its address in the settings.** Those of today stay as they are, so links still work.
- **They are in the order of their labels,** as in the sidebar and on the home screen.
- **Agents, Appearance, Keyboard shortcuts, Projects and Workspaces are one plugin inside Studio** (`apps/studio/src/plugins/settings-pages`). Projects and Workspaces have more pages in them, one for each, and say themselves when one is gone.

## 2026-12-30 — The inspector is made from what plugins put in it

- **Editor has a placeholder `inspectorSections`.** The inspector itself only has the name of the element, its lock and the place for sections. An error in one leaves the others working.
- **Every section gets every element,** and draws nothing for one that it isn't for. So the inspector knows nothing about which elements have which settings.
- **They are in the order that their plugin lists them,** and not by their label, as size belongs beside position.
- **Studio's own sections are one plugin inside Studio** (`apps/studio/src/plugins/inspector-sections`), and read the element from the editor around them. How a plugin from elsewhere reads and changes an element is decided with the first one that needs it.
- **Only the editor loads their code,** so the other screens are not slower.

## 2026-12-30 — Data is a screen that a plugin brings

- **It keeps its own routes,** `data` and `data/$collectionId`, as `/projects/$projectId/$screen` has one address per screen. A route says which screen it shows in its `staticData`, and the rest works as for the others.
- **The Backend in the sidebar is a place for plugins,** the placeholder `backend` of Sidebar. Each entry is a whole group, and finds in it what someone looks for. Collections is the first.
- **A collection is a resource inside that screen,** so its loading, missing and failed states fill only its part of it.
- **The bar shows the name of the screen,** as on the others. The menu for which data is shown is one of its actions now.

## 2026-12-30 — Theme and Assets are screens that plugins bring

- **One route shows every screen of a plugin,** `/projects/$projectId/$screen`. A plugin adds one with the placeholder `screens` of Tabs, so Studio has no route, title, skeleton or list of screens to change for it.
- **A screen brings its own loading state:** its shape, and its buttons in the bar. Studio shows both until the screen is there, also in the page from the server. A section of the theme can do the same.
- **`changesSites` says that a screen shows in published sites,** so the bar has Publish there.
- **A screen that is off says so,** and leads to the recovery screen. An address that no plugin has goes to the project.
- **Theme and Assets are features inside Studio** (`apps/studio/src/plugins/theme-screen` and `assets-screen`), as their code is still used by the canvas. They get their data from there too.
- **What draws the sidebar comes with Studio's own code,** and does not load later like other views. Each project shows it at once, and it was empty for a moment otherwise.
- **"Turn off all but the layout" on the recovery screen leaves the layout on,** as there would be nothing to open. It has a switch of its own.

## 2026-12-30 — The home screen only has places for others

- **Home draws nothing itself.** It has a place for the title, for cards and for what comes below them, and each plugin fills its own: Branding the title, Projects and Workspaces two cards each, Recent and Search what is below.
- **What is in a place goes by its label,** as in the sidebar. The cards for something new come first now, before those for what exists.
- **A card is a UI plugin** (`plugins/ui/card`), which says nothing about where it leads. It is a link when it has an address, and a button when it does something.
- **The top of the bar on the left takes an icon, a label and an address,** and no view, so that no plugin can break the bar.
- **Search offers one action, to open it.** The results are still Studio's own code. A placeholder for results comes with the first plugin that brings some.
- **Projects, Workspaces, Recent and Branding are features inside Studio** (`apps/studio/src/plugins`), as they lead to screens that are still there. Each leaves once its plugin has them.
- **Installing what a plugin uses waits.** Theme toggle is the only plugin that people install, and what it uses comes with Texivora, so nothing would need it yet. It comes with the first plugin that uses another one that people install.

## 2026-12-30 — A layout fills the empty screen, and Studio can always be recovered

- **The core has one placeholder for all that someone sees,** `screen`, and a component for the page they are on, `page`. A layout is a plugin that fills the first and puts the second somewhere. Of several, the first one counts.
- **Studio's own layout goes through it.** It is a feature inside Studio (`apps/studio/src/plugins/studio-layout`), as what it draws still uses code from there.
- **Without a layout, or when it fails, Studio shows the page without menus.** The recovery screen is at `/recovery`, outside Studio's own routes. It uses only what plugins say about themselves, so it works whatever is wrong with one.
- **Turning a plugin off there only stops what it draws, in that browser.** What it decides on the server stays in force, so nobody gets around a role or a lock with it. That is also why it needs no permission.
- **An error in a page stays in the page.** The layout around it goes on working, and leads to the recovery screen.

## 2026-12-30 — People arrange the sidebar, and their browser remembers it

- **An entry moves by dragging it,** or with the space bar and the arrow keys. Those that someone never moved come after the others, by their label, so a new plugin joins the end.
- **It counts for every project,** as each has the same entries, and only in that browser. Nobody else sees it.
- **An entry stays in its group.** The plugin that brings it says which one it belongs to.
- **An entry whose plugin is gone keeps its place** for when it comes back.

## 2026-12-30 — Sidebar, Tabs and Tab link are three plugins

A screen of a project had its place in the sidebar, its tab and its menus written into Studio. Three plugins do that now, and a screen only says that it exists.

- **Sidebar and Tabs know nothing of each other.** An entry can do something else than open a tab, and a tab needs no entry. Tab link joins the two around any component that takes an address.
- **The menu next to the name of a project is gone,** which replaces the decision of 2026-12-27. What was in it is a group below the apps, so pages still come first. A search finds it, and a click is enough. Someone who does not want it there can fold it.
- **Entries go by their label.** A plugin can't ask for a place, as it would have to guess those of others.
- **Which groups someone folded away is kept in their browser,** and not in their account.
- **Studio's own screens go through the same placeholders,** from a feature inside Studio. Each leaves it once its plugin has the screen itself.
- **What only a browser does is no permission.** Opening a tab is an action that a plugin offers, but roles don't list it, as the server never does it.

## 2026-12-30 — Links that plugins draw stay plain links

A UI plugin can't use the router, as sites and other hosts draw it too. Its links are ordinary ones with an address.

- **Studio follows them itself.** A click on a link to a Studio address that nothing else handled goes through the router, so Studio does not load again. It loads what is behind a row ahead once someone points at it.
- **Opening one in a new tab already worked** for every link in Studio, so a row needs nothing for it.
- **An icon is chosen by name** from a list in Base, and not given as a drawing. A definition stays plain data that way.

## 2026-12-29 — Interface plugins say what they draw

What screens are made of are plugins too, in `plugins/ui`. SEO had put its own layout together and did not match the other screens, so there is now one set of parts for that.

- **A UI plugin is plain data:** elements, texts and CSS, with conditions on its props. It needs no code of its own, so it can be stored, compared, and drawn by Studio or a site.
- **It uses plain CSS and not Tailwind.** Tailwind only makes the classes that it finds in our files during a build, and a plugin can be made after that. Whoever uses a part can add CSS to it, which wins, and the SDK refuses CSS that reaches anything else. The colors and rounding come from the variables of the theme.
- **All of ours are made from Base,** so a change there reaches every screen.
- **Ours are defined with the React package of the SDK,** where a UI plugin is a React component as well. One definition is then enough for other plugins and for the code of a screen.
- **Controls stay code for now.** Inputs, buttons and dialogs come from `@texivora/ui`, and go inside the parts.
- **A screen asks what someone can do.** Studio answers from their role, and leaves out what they can't use. The server still checks every call.

## 2026-12-29 — Fonts come from plugins, and sites serve them

Text could only use seven fonts that devices have. The Fonts plugin in `plugins/fonts` adds others, and the kernel has no list anymore.

- **Text stores the name of a font and what draws it without that,** such as `Lora, serif` (page document version 26). Names that pages already had mean the same as before. The kernel only checks that a name is safe to write in CSS.
- **The core asks plugins which fonts a project has.** Its placeholder `fonts` takes a query that lists them, with their files and license. The fonts of devices come from the plugin too, so without its folder text keeps the font it has and there are no others to choose.
- **A site has copies of the files,** so its visitors never contact another company. Only the files of the fonts it uses are copied, with their licenses, and a browser loads those with the characters it shows. In Studio, the names in the catalog are drawn with files from the catalog's own network.
- **A font that only another app of the project uses stays private.** The files of a site include no more than what its own pages are drawn in, as an uploaded font can be one that may not be shared.
- **After a change in a plugin, only sites that show it are published again.** The live release records what plugins gave it, and the platform compares that with what they would give now.
- **The catalog is Fontsource,** which has open fonts, and only those whose license lets anyone serve them. Fonts for Chinese, Japanese and Korean are left out, as each is over a hundred files. A font of your own is a WOFF2 file of up to 2 MB for each weight.
- **Removing a font only stops offering it.** Text that uses it keeps it, so nothing changes on a page by itself. Adding it again brings it back.
- **Plugins can keep files now.** An action saves one through the SDK, which names it after its contents. The backend decides where it goes, one place for each project and plugin, and the plugin never sees that.
- **Fonts are added on the Theme page,** through a new placeholder `sections` of the Theme plugin. The inspector lists the fonts of the project and leads there.
- **Agents use the fonts that a project has** and are told which ones. A page or a theme with another one is refused. Adding fonts is left to people.

## 2026-12-29 — A page keeps what plugins set of it

Each page can have its own title, description and share image. The SEO plugin brings them, in place of the kernel.

- **They are in the page itself,** under `settings` and the name of the plugin (page document version 25). They are then in its drafts, its earlier versions and undo, and are published with it. In a table of the plugin, a draft of a page could not change them.
- **The kernel only knows that they are short values.** The Editor plugin has a placeholder `pageSettings`, where a plugin gives a schema and what draws the settings. The backend checks a page against it on every save. Agents get the same schema, so a plugin's settings are open to them without a tool of its own.
- **A page without its own values shows those of its site.** An empty value is the same as none.
- **A plugin says which of its values are images.** One that a page uses can't be deleted, and the message names the page. An image of another project is left out.
- **What a missing plugin left in a page stays there,** and nobody can change it. Putting the plugin back brings its settings back.
- **The titles and descriptions that pages had moved there** with a migration. The old columns stay until a later one. Pages that were last saved in the first three formats, before layouts, lose theirs.

## 2026-12-29 — Changing components goes along with changing pages

- **A role that can change components, and no pages, has nothing to open.** Studio opens a component from a page, which shows it in use, so the role's switch says **Change components, along with pages**. A role can still allow pages and not components, which is what someone would choose.
- **Studio has no screen for a component alone,** and gets none for this. When the canvas becomes a plugin, it can ask what someone may change of what it shows.

## 2026-12-29 — Plugins say what goes in the head of a site

A site needs an icon, a share image and a say in whether search engines list it. The SEO plugin in `plugins/seo` brings that, and the core knows nothing of it.

- **The core asks, and plugins answer with values.** It has a placeholder `head`, next to its checkpoint, for a query that describes one site. Of each value, the first plugin that gives one decides. The core writes the tags itself, so a plugin can't put markup or code in a page.
- **A release keeps the answer.** Rendering a site again for new data uses the same icon and title, and Studio can tell when plugins would say something else now. A change by a plugin that describes sites publishes those with auto publish on, like a saved theme does.
- **The project's name and description still count** where the plugin has nothing. Deleting its folder leaves every site as it was before.
- **An image that a plugin shows for a site can't be deleted,** by a person or an agent, until another one is chosen. The message names the plugin.
- **The address of the share image is made complete when a page is asked for.** Links need the whole address, and one site can have several.
- **A plugin adds a screen to a site through the Workspace plugin.** Its placeholder `siteScreens` puts the screen in the menu of the project, with Releases, Domains and Redirects, only for people who can do what the screen needs.
- **Titles and descriptions of pages stayed in the kernel at first.** They moved to the plugin in the next pull request, as described above.

## 2026-12-29 — A page or an element can be hidden from a role

An agency can keep pages that are not ready, or parts of one, out of a client's sight.

- **It is a rule in the same table as the locks,** in the Permissions plugin: a role, and the page or element that it can't see. The roles that every workspace has can be named too. Only the owner of the workspace sets one, and they see everything themselves.
- **The server leaves it out,** rather than refusing to open it. An agent sees what its person sees. Where something has to be said about a hidden page, such as why an image can't be deleted, it has no name.
- **Pages are stored whole, also in drafts of agents.** What reads one for someone leaves the hidden elements out, and what saves one from them puts those back where they were. Otherwise, they would be lost once a rule is lifted.
- **A save is refused when a hidden element has no place left,** because what held it was deleted. The message says that something is there, but not what. Losing the element would be worse, and so would one that turns up somewhere else.
- **A link to a hidden page stays valid.** Otherwise, someone could not save a page that led there before. An ID alone says nothing about its page.
- **The home page can be hidden too.** Studio then opens the app at the first page that someone sees.
- **Elements in the design of a component can't be hidden,** but a copy of the component can. The component itself, and the data that a hidden element shows, stay where Studio lists them.
- **It hides nothing from visitors.** Whoever publishes does so for the whole site. Limited pages of sites are step 7 of the [plan](../plans/plugin-first-studio.md).

## 2026-12-29 — An owner can lock elements

An agency that hands a site to a client wants the client to change it, but not the footer or the logo.

- **A lock is for an element and everything inside it,** and names what it keeps: text, colors, size, position, links and everything else. A lock on all but the text lets a client write and nothing more.
- **Only the owner of the workspace sets and lifts locks, and they hold for everyone else.** Whoever decides what others can do could also decide it for themselves.
- **The owner's own agent is not held by them,** because an agent can do what its person can. It has no tool to set or lift one.
- **The Permissions plugin has the rules, and the page format says what they mean.** The checkpoint gives what someone can't do to one thing: the action, the thing and the parts of it. The backend compares pages by that, and knows neither the plugin nor locks. Another plugin can set such limits too.
- **Studio's editor has placeholders for the controls and the marks,** which only the owner sees. For others, the editor itself says what they can't change.
- **The element stays where it is among those beside it,** if its position is locked. Others can be added around it, but not moved past it.
- **A component is checked by its copies.** A change is refused when a locked element would look different by it, also through a component inside that one or the default of a prop.
- **What surrounds an element is not locked with it.** Its parent can still be hidden, or something be placed over it. "Made with Texivora" therefore needs publishing to add it, as the plan says.

## 2026-12-29 — Roles come from the Permissions plugin

- **The kernel, the backend and Studio have no roles anymore.** A grant stores the name of one, and only `plugins/permissions` knows what it means. Without its folder, only the owner of a workspace gets in.
- **A workspace makes its own roles,** in its settings. A role starts with everything or with nothing, apart from the actions it lists, so its maker chooses whether it also allows what comes later.
- **The checkpoint gives what someone can do,** where it gave what they can't. A plugin that fails or is gone then closes a project instead of opening it. If several plugins decide, all of them have to allow something.
- **What a role allows is part of its row.** The table of rules comes with locks and hiding, whose rules are about one element or page.
- **Designer, Editor and Viewer stay, and can't be changed.** They can do what they could before, with one difference: roles now also count for the queries and actions of plugins. Designers can use them all, and editors and viewers can't until a role allows it.
- **Sharing and managing a project stay with the owner.** No role can allow them, because someone could then give themselves everything.
- **An invitation needs a chosen role.** Studio doesn't know which ones there are, so it can't pick one.
- **Every workspace has Permissions, and nobody can remove it.** Its people would lose their access without it.
- **Each check stands alone in Studio.** Someone may publish and not edit pages, or edit pages and not add variables, so each button asks for its own action.

## 2026-12-29 — Plugins get their versions by themselves

- **`pnpm plugins:release` works out the next version of a plugin** that projects can install, by what others can see of it, and writes it to `plugins/<name>/releases.json`. The commit hook runs it for changed plugins, and the push hook and CI fail when a file is out of date. It replaces the `releases.ts` that was written by hand.
- **It compares with the version on `main`,** so a stack of branches gives a plugin one new version, not one per commit.
- **Any change to a plugin's code is at least a fix.** What a comparison of definitions can't see, its author says with `version`.
- **Each version keeps what its elements did,** with the icons drawn, so a project that installed it sees no change.
- **Only plugins that projects can install have versions.** The others, such as Editor, are always as new as Texivora itself.
- **Theme toggle starts at 1.0.0.** Projects that have 0.1.0 keep it.
- **A pack of icons goes up by a minor version,** with the `semver` library, because icons that a page shows can't be taken away.

## 2026-12-29 — Our own plugins may use Texivora's components

- **Plugins that we make may import `@texivora/ui`,** which other plugins can't. Without it, each view would need buttons and dialogs of its own that look like Studio's.
- **It ends when the UI plugins in `plugins/ui` can replace it.** From then on our plugins use only what every plugin can.

## 2026-12-29 — Plugins are plain objects, with their own errors

- **A plugin groups what it has by what it is:** `queries`, `actions`, `components`, `placeholders` and `settings`, each a plain object. `offers` and the functions around each part are gone.
- **Other plugins can use everything in them,** apart from what says `internal: true`.
- **Every part has an error of its own,** made by `definePlugin`. It says which part of which plugin failed and at what. The cause never leaves the server.
- **Studio hosts plugins with the SDK's `PluginHost`.** A view uses `usePlugin` for any plugin in its `uses`, which replaces `useCore`. Studio still answers only for the core. Calling the server code of other plugins comes with Permissions, the first one whose screens need it.
- **The devtools have a panel for plugins,** in development only. It shows which plugins, placeholders and components a page has, and which queries and actions ran, without what they were given.

## 2026-12-29 — Studio draws what plugins put in it

- **Studio's layout is a plugin,** `plugins/studio`, that offers placeholders. The bar on the left and the bottom of the settings are the first two. Studio finds plugins by their files and draws what they contribute, without knowing any of them.
- **A plugin's views load when they are first drawn,** and an error in one leaves the rest of Studio alone.
- **Updates is the first plugin with something to see.** It shows the running version, checks for a newer one and updates to it. It never names Studio: `plugins/studio-updates` puts it there, so another app can place it elsewhere.
- **The core answers what depends on the app:** which versions there are, and how to refresh. In Studio, refreshing saves drafts first, and says so if some could not be saved.
- **Views reach the core with `useCore`,** from the core's own plugin. The SDK should have this for every plugin that a view uses. That comes with the devtools, which need the SDK too.
- **Every plugin counts as part of the backend and of Studio** when the checks for a change are chosen, because both find plugins by their files.

## 2026-12-29 — What people can do is listed by the plugins

The kernel had the only list of what a role can allow. Permissions has to offer rules for plugins it has never heard of, so the list has to come from them.

- **The backend makes the list from every plugin that comes with Texivora:** each query and action, with its label. Adding a plugin changes nothing else.
- **A name starts with the plugin's folder,** such as `notes.create`, so two plugins never have the same one. What the kernel called `pages.edit` is now `editor.editPages`, and `site.publish` is `workspace.publishSite`. Rules will be stored by these names, so they changed before there are any.
- **Workspace is a new plugin,** which offers what people can do with projects, people and sites. Editor offers what they can do with pages, components, images and data, and Theme with the theme.
- **The core still runs these actions itself,** until their screens move into the plugins.
- **The kernel keeps its three roles,** with the new names, until Permissions replaces them. A test checks that a plugin offers everything they allow.

## 2026-12-29 — A commit is quick, and a push checks everything

The commit hook ran types, tests and builds, and the push hook the browser tests. Every fix went through all of them, and a commit of only plans still ran the script tests and checked the formatting of the whole repository.

- **A commit formats and lints its files, and checks types.** It can hold a failing test, which stays on the computer.
- **A push runs all the rest,** for the commits it adds. Nothing reaches GitHub with fewer checks than before.
- **Integration tests run beside the other checks.** Two at a time is what a computer with other work on it has the memory for.
- **Docs, plans and changesets alone run no checks but the changeset's.** The commit formats them, and nothing else can fail because of them.

## 2026-12-29 — Plugins decide what people can do, at one checkpoint

Roles are written into the kernel. Before Permissions can be a plugin, the core needs a place to ask one, without knowing which.

- **The core is a plugin too,** `plugins/core`. It offers `checkpoint`, a placeholder that takes a query of the plugin that decides. The query gets a person and a project, and gives what they can't do.
- **The core asks before every operation on a project,** and before every query and action of a plugin. Those are named after the plugin, such as `notes.create`.
- **A write also checks that no rule changed since it was asked.** Each workspace counts the changes of plugins that decide (`rules_revision`, migration `0060`), and every write of the request compares that number.
- **The workspace's owner is never stopped.** If a plugin that decides can't answer, only the owner gets in.
- **Only a plugin that the whole workspace has is asked,** because only the owner can add and remove one. People could remove one of a project that is there to stop them.
- **For now a plugin can only take away** from what a role gives. Giving more comes with Permissions, which replaces the fixed roles.
- **Lists of projects, and jobs that run in the background, don't ask yet.** They follow the fixed roles until Permissions.
- **The workspace remembers which of its plugins decide.** If a deploy lacks the server code of one, only the owner gets in. Adding or removing one counts as a change of the rules.
- **Reading drafts of live items needs `editor.editItems` everywhere,** also in the preview of a query and in copies for development. Every role that has `editor.editData` had it too, which a plugin can change.
- **No plugin decides anything yet,** so nothing changes for people.

## 2026-12-29 — The backend runs any plugin's server code

The backend had a service, four operations and a fixed source of its own for Notes. Every plugin with server code would have needed the same.

- **Texivora finds a plugin's server code** by the `src/server.ts` in its folder, as it finds the versions in `src/releases.ts`. It says the plugin's ID, its name for the audit log and where its tables are.
- **One operation, `plugin.run`, runs a query or action** of any plugin that the project has, whether the project or its workspace installed it. The plugin checks what it is sent.
- **Until Permissions decides,** everyone who sees the project can read what a plugin has, and only the workspace's owner can write. Every write checks that again, and that the plugin is still installed. What an installation allowed, reading or writing, no longer counts: Texivora only ever set both for Notes, and no screen could take them away. One that is turned off stays closed.
- **Notes belong to a project, and no longer to one installation** (migration `0059`), so a project keeps them when its workspace installs the plugin. A later migration drops the old column, once no old Studio writes it.
- **There is one version of a plugin's server code,** the newest. A project that keeps an older version of the plugin runs it too, so it has to keep working with what older versions ask.
- **An installation is no longer tied to an exact source,** and a plugin with server code no longer needs a Backend part. That replaces the exception for Notes [below](#2026-12-29--each-query-and-action-of-a-plugin-is-a-permission).
- **Nothing installs Notes for now.** It is a test of all this, and is not offered on the Plugins page.

## 2026-12-29 — Each query and action of a plugin is a permission

A plugin said for each query and action whether it needs `read` or `write`. With only those two, a role could not tell writing notes from deleting them.

- **`read` and `write` are gone from the SDK.** Each query and action has a label, such as "Write notes", and a role will allow or forbid it by itself.
- **A contribution can name the one it is for,** so Studio can leave out what someone can't use. The server still checks every call.
- **The checkpoint is not a concept of its own in the SDK.** It will be a placeholder of the core that takes a query of the plugin that decides.
- **Notes still follows what its installation allows,** reading or writing, until Permissions decides.
- **Projects that have Notes keep it without a migration.** The backend also runs an installation of the source before this one, which is otherwise tied to its exact source. This is an exception for this one change: the two take and give the same, store notes the same way and need the same access. A source that behaves differently still needs its own version.
- **Going back to an older Studio** closes Notes in projects that installed it since, until the new one is back. Their notes are kept. Studio has no screen to install Notes yet.

## 2026-12-29 — Permissions waits until it can be a plugin

Roles, locks and hiding were built once in the kernel, the backend and Studio, with only their tables in a plugin's folder. That is what the [plugin-first plan](../plans/plugin-first-studio.md) is there to end.

- **What a plugin needs comes first:** actions, queries, components and views in the SDK, and a checkpoint in the core that a plugin answers.
- **Permissions is then defined with `definePlugin`,** and its folder has all of it. Nothing imports it, and taking it out needs no other change but the lockfile.
- **It knows no other feature.** Editor offers seeing and changing an element as actions, and compares pages itself. Permissions only keeps rules about actions and targets.
- **Roles, locks and hiding share one table of rules,** in place of four tables. None of those tables was merged.
- **The SDK uses react-layout's validator** for the props of a component, and not react-layout itself, because a definition has to be readable without React.

## 2026-12-29 — Every check names an action

Five broad permissions said what a role can do, such as `design` for pages, the theme, images, data and publishing together. A workspace that makes its own roles needs to tell those apart.

- **Each operation names one of 13 actions,** such as `pages.edit` or `site.publish`. A role is a list of them. Designer, Editor and Viewer can do what they could before.
- **The address of a site is an action of its own.** A new address breaks the links to the old one, so designers publish and only the owner chooses where.
- **Opening a draft of an agent needs everything that the draft can change:** pages, components, images, data, items and redirects. Otherwise someone could change through an agent what their role keeps from them.
- **The kernel has the list for now.** The features it is about are not plugins yet. Each plugin names its own actions once it brings the feature.

## 2026-12-29 — A plugin can be installed for a whole workspace

Each project installed its own plugins, so something that every project should have, such as roles, had to be installed in each of them and was missing from new ones.

- **The workspace's owner installs a plugin once,** and every project has it, also those that are made later. Only a plugin that every project can use qualifies.
- **It is one record for the workspace,** and not one per project. The database combines both kinds in one view, `project_plugins`, and everything that asks what a project has reads that.
- **It goes before a project's own.** A project that installed the plugin itself keeps that record, and has its own again once the workspace's is removed.
- **Only the owner removes it, and not while a project uses it.** Studio names those projects.
- **While a new version of Studio is deployed, the old one does not see it.** It only shows the plugin as not installed for that moment.

## 2026-12-29 — A plugin reads and writes its own tables

Notes had its table, but the backend had the code to find and save notes. Every plugin with data would have needed code of its own there.

- **A plugin's server code finds and saves its rows itself,** through the `tables` and `commit` that the SDK gives it. For Notes that is `src/server.ts` in its package.
- **The SDK knows no database.** It describes a table with `table()`. `@texivora/plugin-sdk-drizzle` stores it with Drizzle, and has an entry point for each kind of database. SQLite is the first.
- **The core keeps the rows apart.** The adapter adds the project or workspace to every read and write, whatever the plugin asks for. It replaces `tenantTable`.
- **Every `commit` of a plugin checks again that the person may do it, and records it,** in the same write. The record has the name of the plugin and the action, such as `notes.create`.
- **Notes that were installed before keep working.** The backend still accepts the two earlier sources, because this one takes, gives and stores the same.

## 2026-12-28 — A plugin's package has its tables

The Notes table was defined in the core database package, although only Notes uses it.

- **A plugin of ours defines its tables in its own package,** as `src/tables.ts`. Notes is the first. Its data and its migration stay as they are.
- **The core only gives a plugin the rows of one tenant,** through `tenantTable` in the backend, which the [SDK's adapter](#2026-12-29--a-plugin-reads-and-writes-its-own-tables) replaced later. It adds the project or workspace to every read and write, and to every new row, whatever the query says. D1 has no row-level security, so without it one forgotten condition would show a customer the data of another.
- **The scope must name a tenant.** TypeScript requires it, and an empty or missing value is refused when it runs.
- **Migrations stay in one folder for now.** Their order matters for all of them together, and no plugin has a new table yet. The Permissions plugin will be the first.

## 2026-12-28 — A workspace has members

A workspace had an owner, and people who were each invited to one project. Roles for a whole workspace need to know who belongs to it.

- **The owner is a member, and so is everyone that a project was shared with.** The database adds them, so a Studio from before this change does too while a new one is deployed.
- **Being a member gives no access by itself.** What someone can open still comes from the projects shared with them. Someone who loses their last project stays a member until the owner removes them.
- **Removing a member takes away all of their access in the workspace at once,** open invitations included. What they made stays, and so does the record of what they did.
- **Only the owner sees and removes members.** Who else may is for the Permissions plugin to decide later.

## 2026-12-28 — Studio is built from plugins that work together

Theme toggle, the first plugin that adds an action to elements, needed changes all over the app. The [plugin-first Studio plan](../plans/plugin-first-studio.md) is now the active one, before watching an agent work live. Its first step lets plugins build on each other.

- **Plugins are no longer only headless.** The [plugin foundation design](plugin-design.md) gave applications all presentation. Studio's own screens will come from plugins too, UI included. On a site, a plugin still only offers elements and actions, and the designer places them.
- **Permission rules and their screens will move to a plugin,** as will sign-in. The core keeps enforcing them, so no plugin can skip the check. Until then, roles and permissions stay as they are.
- **A plugin says what it `offers`, `uses` and `contributes`.** Theme offers the color scheme as a setting, Editor offers a placeholder for what elements can do, and Theme toggle uses both. The SDK names none of these.
- **Texivora finds the plugins that come with it** by the `src/releases.ts` in their folder. A new one needs no change outside that folder, apart from the lockfile.
- **`elementActions` left the SDK.** Theme toggle keeps its release, version and action names, so projects that have it and pages that use it stay as they are.
- **Plugins can't use each other in a circle,** because one has to be defined before another can use it. Nothing has to look for circles as long as plugins are code.
- **Actions that plugins share wait** until a plugin needs one. Nothing in the first step would have used them.
- **Sites still know one setting,** the color scheme. A plugin can offer another, but no site can change it before the renderer supports it.

## 2026-12-28 — The notifications say what an agent saved by itself

An agent that may save its own work changed a project without the person hearing of it, unless they read the agent's chat.

- **It is news of something done, so it is green,** beside the blue drafts that wait for the person. It names what changed, or the pages of a new app, and opens the theme, the app or the plugin. The number on the bell leaves it out, as there is nothing to decide.
- **It quotes the words that the agent passed on, and says that they come from the agent.** Texivora can't verify them, but the person can: someone who never wrote them sees it here. An agent that works directly does not have to pass any on.
- **It is written together with the work.** An agent can't save without it, and it never tells of something that failed.
- **Adding a plugin counts too,** because that never waits in a draft. The write checks the choice of the person again there as well, so a large icon pack that is still being copied is not added after they switch to drafts only.
- **The person sees it until they clear it, for up to seven days.** The audit events are the record, so a cleared one is deleted. An agent can't clear one.
- **Studio reads what changed again.** A page that is open in an editor stays as it is, so nobody loses what they were typing. Saving it says that there is a newer version, and opening it again shows that one.

## 2026-12-28 — People decide how much agents do by themselves

An agent could prepare changes, but only the person could apply them, even someone who would rather have it just do the work.

- **There are three choices:** always make drafts, make drafts unless the person says otherwise in their request, or work directly. The second is the default, because it is safe for those who never open the settings and still lets them ask for more.
- **The narrowest choice counts:** the project's, else the workspace's, else the person's own. Only the owner of a workspace sets the first two, and then they hold for everybody's agents there.
- **An agent can never change it,** whatever it is asked. No tool does, and the operations refuse a call that comes from an agent.
- **Adding a plugin follows it too.** It has no draft, so an agent that only makes drafts is refused, unless the project already has the plugin. With the other two it does not wait: a draft can need the icons of a pack before anyone can look at it, a plugin changes no page by itself, and the setting says so.
- **An agent saves a draft that it made with one tool,** `apply_draft`. The draft of another agent is out of its reach. When the person has to ask for it, the agent passes on what they wrote. That is no proof, as an agent could make it up, but it makes the agent look for it. Someone who wants to be sure chooses to always get drafts.
- **Some changes to an app still wait:** deleting a page, component, collection, item, variable or image, a new address for a collection, fields that go, change their type or become required, items that are or will be published, and redirects. So does a change to something that was saved again since the agent started from it, as it would replace newer work. They stay in the draft, and the agent says so.
- **No site is published,** also not one that Studio publishes after each save. It gets the changes the next time it is published. A new collection comes with published items, but no site shows them before that.
- **Publishing and deleting always ask the person,** also when an agent works directly.

## 2026-12-28 — Visitors can switch a site between light and dark

A site showed one color scheme, or followed the visitor's device. Many sites have a button for it, and nothing in the editor could make one.

- **It is a plugin,** Theme toggle, which comes with Texivora and which any project can install. It adds the actions **Toggle theme** and **Cycle theme** beside those that open a page or a link, so any element can be the button.
- **A plugin names a setting and its values, and brings no code.** The plugin SDK knows no settings. Texivora decides which ones a site has, so far only its color scheme, and leaves out an action for any other.
- **Published pages can now have one script,** the same on every site, and only on pages of a site that has such an element. The sites Worker allows it by its hash, so nothing that someone types can run. Doing it with CSS alone was rejected, because it could not remember the choice on the next page.
- **The visitor's browser remembers the choice** in its local storage, for that site only. It is applied before the page is drawn, so the colors do not flash. The site stores nothing about a visitor.
- **An icon can show the option that is chosen,** such as a sun or a moon. All of them are in the page, and CSS shows the one that fits.

## 2026-12-28 — What someone accepts stays what they looked at

- **A deletion that an agent adds while someone reviews its changes starts unchecked.** They can have chosen another change to the same thing before, and the button would have deleted it instead.
- **The dialog that adds a new app lists what comes with its pages,** such as collections and components, because the project gets those too.
- **Redirects are checked through those that were there before.** A draft is refused when a chain ends at a page that is left out, or goes around in circles until a page is published.
- **A dialog without a button of its own gives the focus back** to what opened it.

## 2026-12-28 — The icon picker is one list

Each pack had a section with a button for more icons, so finding one in the last pack took many clicks.

- **The icons of all packs are one list,** and the closest names come first, whichever pack they are from. A button in the search field chooses packs.
- **More icons load while scrolling,** 96 at a time. The names are all known, so searching asks the server only for drawings that were not loaded before.

## 2026-12-28 — Agents find and add plugins themselves

An agent that needed icons could only ask the person to install a pack, and drew them as pictures instead.

- **`find_plugins` searches what the Plugins page shows,** by name, or an open pack by an icon it has, and `add_plugin` installs one in the project.
- **It is not part of a draft.** Installing a pack changes no page, and an outline that shows its icons is only valid once the project has them. The project's history says which agent added it, and people can remove it like any other.
- **The person's own rights decide,** and the agent needs to be allowed to make drafts. Whoever can design a project can install what its workspace offers it. Only the owner of a workspace can bring a new pack to it.
- **An open pack is copied by a Workflow, 400 icons at a time.** In Studio the browser copies it, but an agent has none, and one request may not compute long enough for a whole pack. The agent waits about 20 seconds, which was plenty for a pack of 2,200 icons, and can ask again for a larger one.
- **A copy that fails is deleted,** so the next try starts from the beginning.

## 2026-12-28 — A new app can be accepted page by page

A draft of a new app was added whole or not at all.

- **The review lists its pages, and those left out stay in the same draft,** which becomes one of changes to the app that is there then. Its agent goes on with it, and its person decides on the rest as on any other change. A second draft for the rest was rejected: the agent would not know of it.
- **The home page always comes along,** as an app opens with it. A page that links to one left out is refused with the name of that one, as in changes to an app.
- **Everything the pages share comes at once:** components, variables, collections and images. Redirects wait with the pages, because they can lead to them.

## 2026-12-28 — Accepting an agent's changes looks at what visitors get

- **Redirects are followed to their end** when a draft would send visitors to a page that is not live yet. One redirect can lead to another, and looking at each by itself missed that.
- **A page without an address counts with the one publishing gives it,** made from its name, so a redirect to it is held back or refused like any other.
- **The version of a draft lists every live item with its revisions.** A sum of them was the same for different items, so a change someone made meanwhile could go unseen.
- **What a deleted item would lose is no warning,** unless its deletion is left out.

## 2026-12-28 — Agents' drafts are an inbox at the top of the sidebar

Drafts were rows below the apps of a project, and looked like those.

- **They come first, right under the search of the sidebar,** and look different from what the project has. Each says what it is, which agent works on it, and whether it still does or waits for a review. Theme changes are there too.
- **The status is an icon without words,** so the list can be scanned. The buttons to accept and discard take its place when someone points at a draft.
- **Accepting is possible without opening a draft.** The button lists everything that would be accepted first, where changes can be left out, and accepts exactly that. It points to the review when something would be lost, such as what someone saved meanwhile.
- **Accepting a theme opens its review.** Only the Theme page knows whether the theme has unsaved edits, and those must not be lost.
- **A draft has a context menu,** like everything else in the sidebar.

## 2026-12-28 — An open draft follows its agent

- **A draft that is open is read again when its agent changed it.** Studio asks for the notifications every two seconds already, and those say when each draft last changed, so nothing new has to be polled. A change made while the draft is being read is read right after, instead of starting over, so a fast agent does not keep the page from showing anything.
- **Words with a link drop the space where their line breaks.** Texts keep every space, and the one at the end of a line was underlined past its last word.
- **A row that is taller than its content centers in all of its height.** A minimum height made only the element taller, and not the box that arranges what is in it.

## 2026-12-28 — A plugin says part by part what can change about it

A plugin listed the names of what its owner could change, from a fixed set in the SDK. Icons were not in it, so giving a pack other icons needed a function beside `edit`.

- **`.withEdits()` marks what can change with `true`,** at any depth, in the shape of the plugin. Without it a plugin has no `edit`. Adding `icons` to the list was rejected, because every other field would need the same again. A schema for the changes was rejected too: it is code, so a stored pack would lose it.
- **What only the owner's own icons allow is a condition in that object,** such as `author: isOwn`. A function that returned the edits was rejected: it hid the plugin's type, so TypeScript could not check a change to it.
- **The release before this cannot read a pack saved with it.** Once a pack is added or changed, the release that added `.withEdits()` is the oldest one to roll back to. Packs saved before still read.
- **An owner can only send what the form asks for.** The number of icons may change as well, but only with the icons, which the server stores.
- **Packs stored earlier still hold the list.** It is turned into edits when they are read, so no migration has to run while the older version of Studio still reads them.

## 2026-12-28 — A review says what accepting does

Reviews of the new kinds of agent changes found cases where accepting did more than the page said.

- **The review is out of date once an item it counted differs.** That goes for an item that the draft changes or deletes, and for any item of a collection that would be deleted or whose changed fields empty values. Publishing an item, or taking it off the site, counts too.
- **Warnings follow the choice.** A value that would be emptied counts as filled in again only while the item that fills it in is chosen too.
- **The preview shows the whole draft,** as accepting all of it would save it. Items the draft deletes are gone from it, and values that cannot be converted are empty.
- **Hiding an item only hides it.** What someone wrote in it meanwhile stays.
- **A redirect that works is not pointed at a page that is not live yet.** Redirects count at once, and new pages only when the site is published. So on a site without auto publish, such a change is refused: the person accepts the page, publishes, and then accepts the redirects.
- **Taking something back leaves a draft that can be reviewed.** It is refused while that would use something else the draft deletes, or leave the app with nothing but error pages.
- **Items for designing do not keep an image or a page.** Everything an agent adds is copied there, and agents cannot change the copies. If those counted, an agent could never delete an image that it had added with an item. Live items do count. Studio's own deletion does not look at development items either.

## 2026-12-28 — An agent changes the redirects and the name of an app

An agent could move a page to another address, but not keep the old one working, and could name only the apps it made.

- **All redirects of a draft are one change,** and so is the name. A person accepts each with the pages or without them.
- **The draft holds only the redirects that differ.** Keeping the whole list was simpler, but would undo what people changed themselves meanwhile.
- **Redirects work as soon as they are accepted,** as in Studio, and need no release. So one that leads to an address of a page that is left out is refused.
- **Only the owner's agent renames an app,** since only the owner can do that in Studio.

## 2026-12-28 — An agent deletes things once a person accepts it

An agent could change everything in a project and delete nothing, so what it replaced stayed behind.

- **A deletion waits in the draft like any change.** The review lists deletions first, shows each thing as it is now, and says what can't be recovered.
- **Something only the draft has is deleted at once.** Nobody has accepted it, so there is nothing to ask.
- **Nothing goes that something else still uses,** in any app of the project. The agent is told what uses it, to change that first. Deleting it anyway was rejected, because it leaves broken links and pages that cannot be published.
- **Accepting checks that again.** A page cannot be deleted while the change that takes its link away is left out, or when someone linked to it since.
- **Every app keeps a page,** and an agent cannot delete an app.
- **`undo_change` takes a change or a deletion back.** The `remove_` tools did that for changes, but now they delete.

## 2026-12-27 — An agent changes the variables of an app in a draft

What a list shows, and in what order, is decided by its variable, so an agent could not change that on an app that was there.

- **A variable joins the draft with its first change,** as pages and components do, and is accepted by itself or with them.
- **The review shows what it read before and after,** and the first page that shows it, because a variable is nothing to look at by itself.
- **A column that pages show cannot go.** Those pages could not be published any more, in this app or another one. The agent is told which pages show it, to change them first.
- **Accepting some changes checks the same.** A page that shows a new column cannot be accepted without its variable, nor a variable that loses a column without the page that stopped showing it.

## 2026-12-27 — An agent changes the components of an app in a draft

A header is on every page, so an agent that could only change pages could not change it without breaking its copies.

- **A component joins the draft with its first change,** as a page does. In the draft, every page already shows it with the changes.
- **It is an item of its own in the review,** with its changes, the pages that show it, and whether other apps have it. It can be accepted without the pages, and the other way around.
- **The review draws it by itself,** filled in as its first copy is. Its largest page was the alternative, but there the change can be far down or hidden.
- **What a component compares to is its content.** All components of a project share one revision, so that revision would warn about every save of any of them.
- **A component that other apps offer cannot get a link to a page of this app, or a variable only this app has.** The other apps would break. The agent is told to add a prop for it.

## 2026-12-27 — An agent changes the pages of an app in a draft

An agent could only build new apps. Now it can also change the pages of a Web app the project has, and add some.

- **It is the same kind of draft, with the same tools.** `edit_app` starts it in place of `create_app`, and an agent then edits, looks and adds as it does in a new app.
- **A page joins the draft with its first change.** The draft holds only what differs, so whatever a person does to other pages goes on as usual.
- **The person sees each page before and after,** with a list of what is new, different and gone. Elements keep their IDs, which is how the list knows, so the guide tells agents to change an element and not replace it.
- **They accept all pages or some.** The rest stays in the draft for the agent to change. A page that links to a new one cannot be accepted without it.
- **Nothing someone saved is replaced unseen.** Accepting holds for the draft and the saved pages as they were shown. If someone saved a page after the agent started on it, the review says that accepting replaces that. Refusing such a page was rejected: one small edit would throw away the agent's work.
- **Designers can do this,** as they can save pages. Adding a new app stays with the owner.
- **Accepting is a save,** so auto publish follows if the app has it on. The audit log says that the pages came from a draft.
- **New components, collections, variables and images come with the first pages accepted,** since any of the pages can need them. Changing the ones the project has comes next.

## 2026-12-27 — An agent's theme opens in a review of its own

A proposed theme opened in the steps that import a theme. They match tokens of an unknown file, so every token of the theme was listed with a menu, and nothing showed what the agent changed.

- **The review lists only what changes,** each field before and after, beside a page drawn with both themes.
- **People accept all of it or single changes.** What they leave out goes, since the proposal is outdated once the theme is saved.
- **Accepting saves the theme.** The review is where someone decides, so a second step to save only hid that nothing had happened yet. Auto publish follows as for any save.
- **With unsaved edits, accepting adds to them instead.** Saving would save those edits as well, which nobody asked for.
- **A new token keeps the ID it was proposed with,** so a page the agent builds next can use it.

## 2026-12-27 — Studio says when an agent made something

An agent's draft was a line in the sidebar, or an address in the agent's own chat, so people missed it.

- **A pop-up says it as it happens,** and stays until the person closes it, opens the notifications or opens the draft. One pop-up follows a draft while the agent builds on it. What was already there when Studio opened is only in the notifications.
- **It shows what changes,** such as each color before and after, because that is what decides whether to look now.
- **Drafts stay in the notifications until they are accepted or discarded.** Clearing the list leaves them, and the bell counts them.
- **A theme draft leaves the list once the theme was saved after it,** since it can no longer be accepted as it is.
- **The list asks every two seconds, as it did for other notifications.** That needs no connection that stays open. Watching an agent work will need one.
- **Only the person whose agent it is sees a draft,** and only while they can design the project.

## 2026-12-27 — Four colors say what a notice means

Notices and labels were gray or navy, so what needed attention looked like everything else.

- **Green is done, blue is news, amber is a warning and red is an error,** in toasts, alerts, badges and notifications.
- **They are theme colors,** `success`, `info`, `warning` and `destructive`, each with a soft `-muted` background, and have values for light and dark. Screens use these and never a color of Tailwind's own, so one place decides them.

## 2026-12-27 — The project sidebar shows what you work on, and a menu the rest

The sidebar listed everything a project has at once, so its pages sat between links that people open now and then.

- **A menu next to the project's name holds Theme, Assets, Plugins and Releases.** They are one click further away, and the sidebar keeps the parts with their pages, components and data.
- **With several Web apps, the menu names each app's releases,** as Releases alone would not say whose. It marks the app that is open.
- **Each item keeps its right-click menu,** which opens it in a new tab or in split view.
- **The sidebar's search covers what the sidebar shows,** so it no longer finds those four.
- **Pointing at an app says its type.** Its icon alone did not tell a Web app from a Mobile app.
- **Only the app that is open is expanded,** or the Backend while its data is open. Screens of the whole project, such as Theme, keep the last one expanded, so the sidebar does not jump between tabs. What someone opens or closes by hand holds until they go to another app.
- **The Backend lists its collections directly.** Its Data link led to the first of them, and the other data tools are on that screen.
- **Not found and Error are system pages,** in a closed group below the others, because few people edit them.

## 2026-12-27 — A plugin says what can be edited, and Texivora who may

Studio and the backend each had their own list of what can change about an icon pack, so any other kind of plugin would have needed another form.

- **The definition lists what can change,** as `editable`. Whoever writes a plugin knows best what has to stay, such as the credits of an open pack.
- **Editing is part of the plugin SDK.** `definePlugin` and `loadPlugin` return the plugin with `edit`, `editForm` and `describe`, so Studio has one form for every plugin, and the backend checks a change with the same rules.
- **Who may edit stays with Texivora,** because a plugin knows nothing of workspaces and people. The same goes for which projects can use it.
- **The author and the number of icons are in the definition too,** so a description that nobody wrote is always made from what is true now.
- **Who made a plugin is not who made its icons.** `author` names both: Texivora made the plugins of open packs, and the pack's makers the icons. For icons that someone brought, their workspace made the plugin. Our other plugins, such as Notes, name Texivora.

## 2026-12-27 — The whole browser suite runs once per pull request

Almost every commit ran 30 or 31 of the 31 browser spec files, because most source files are claimed by no spec. That made a commit take 8 to 12 minutes.

- **A commit runs only the browser specs that changed or claim a changed file.** The push hook runs the rest, for the commits it adds. The catch is that a fault found only in a browser can show up a few commits later.
- **`main` ignores the list of claims.** The code that drops things on the canvas was claimed by the images spec and not by the variables spec, which drags a variable there, so neither CI nor `main` would have run it. `main` now runs the whole suite of every app a change affects, and reuses a pull request's run only when that ran whole suites too.
- **The whole suite takes four machines instead of two.** Each repeats about a minute of setup, so this costs about two more minutes of Blacksmith's and saves one of waiting. Six would save little more. More workers on one machine save nothing: four took as long as two, and six took longer and failed a test.

## 2026-12-27 — Stacked pull requests no longer run checks in CI

December used about 7,170 GitHub minutes, $43 against the $18 a month that the plan includes. Checks on pull requests were 4,000 of them, reviews and what runs after a merge 1,600 each. 232 pull requests ran their checks 570 times.

- **A stacked pull request runs nothing.** GitHub starts a run for every one, as if it targeted `main`, so each job is skipped by the branch the pull request really targets. Each push to a stack ran the checks of several pull requests. The commit and push hooks run the same commands first, a stack is merged in one go, and `main` runs everything again before it deploys. The catch is that a fault which only shows in CI is found later.
- **One run can check a whole stack,** started by hand on its top branch.
- **All checks run on Blacksmith,** which has 3,000 free minutes a month and had about 730 used. They need no deploy credentials. Deploys, releases and reviews stay on GitHub.

## 2026-12-26 — Nothing goes live from a run that failed to release

GitHub refused the version tags of a release because of an error on its side. The run failed, but its deploys had started beside the release job, so the new versions went live without tags or GitHub releases.

- **Deploys wait for the release job.** This adds about a minute to a deploy, and more when many versions are released at once. A run that stops there is deployed by a rerun or by the next run.
- **The tag push is tried again** for about three minutes. Pushes of more tags had worked before, so it is not split up.

## 2026-12-26 — The Plugins page lists every icon pack there is

Studio came with two icon packs, and a workspace's owner found all others in a dialog.

- **There are no included packs any more.** The same two are among the 280 open packs, so ours only added code, build steps and a second way to install. Projects that have one keep it, with its icons.
- **Open packs are plugins in the list,** with the same card, search and Install button. Only the owner of the workspace sees those it does not have yet, because only they can add plugins to it.
- **The browser installs, and can be stopped.** Reading a large pack takes more than a Worker may use, so the page has always done it for open packs. Installing in the background after the response is gone with the packs that used it. An install ends when Studio is closed, so the browser asks first.
- **A card says under which license a plugin is,** because it can be installed from there.
- **Its progress is where its Install button was,** with a button that cancels it and deletes what was stored.
- **Uploading icons opens beside the list,** as a plugin does, instead of over it.
- **A plugin without an icon of its own shows who makes it:** the picture of the GitHub account it links to. No list of open packs has logos, and 266 of the 280 link to an account. For some that is a photo of a person. The others, and packs that someone uploads, show the first icon they bring.

## 2026-12-26 — One plugin package holds everything about icons

What a pack is, how it is checked and how it is stored was spread over a package, five Studio files and one backend service.

- **`plugins/icons` has all of it, as plain functions.** It draws nothing and reaches no server, so Studio and the backend each decide how to use it.
- **Every pack is defined through the plugin SDK's `definePlugin`,** an open one as well as someone's own. A pack we make for a workspace is then no different from a plugin a developer writes.
- **Reading packs from elsewhere has entry points of its own,** `/open-packs` and `/svg-files`, because they are large and only needed while adding icons.

## 2026-12-26 — The project bar shows what the open screen can do

The bar below the tabs had the canvas's buttons on every screen, and most screens had a third bar of their own below it.

- **A screen's title and actions go into the project bar,** instead of a bar of their own. One place is easier to find, and the content gets the room.
- **Colors, sizes and New page show with the canvas,** and Publish where something is made that it publishes. The sidebar toggle and the project actions menu stay on every screen.
- **Mod+F focuses the screen's own search,** on Plugins and in a collection. A browser's search only finds what is drawn, while ours also finds the rest. On other screens the browser keeps the key.
- **Controls are there while a screen loads.** They never change, so a skeleton would only make them flicker. Those that act on what is loading are disabled until it is there, and the others work.
- **A page loads as itself.** Skeletons have the size and place of what they stand for, instead of a spinner in an empty pane, so nothing moves when it arrives. Every screen of a project works this way: the page and its skeleton are made from the same frames, and a screen's module names its skeleton, because it has to show before the module is there. On Plugins, cards still being read take their places in the grid, and a card's icons and picture fill squares that are already there.

## 2026-12-26 — A pack's new icons reach every project at once

The owner of a workspace can add, replace and remove icons of a pack they brought.

- **Every project that has the pack gets them,** without an update for each. The owner made the change, and one pack that looks different in each project would be harder to understand. This differs from packs that come with Texivora or are open, whose new versions someone else makes.
- **An icon that a page or component shows cannot be removed.** The page would lose it, and could not be published. Studio names the icons and the projects.
- **All icons are sent again.** Changing only some files would need a second format for packs. A pack of 650 icons takes about a second.
- **Published sites do not change,** because they have the drawings in their pages.

## 2026-12-26 — The owner of a workspace edits its plugins and chooses their projects

A plugin was fixed once it was added, and every project of the workspace could install it.

- **Access is given to projects, not to people.** A plugin is installed in a project, and sharing already says who designs it. A second list of people would have to agree with that one.
- **A project that has a plugin cannot be left out.** Its pages could lose their icons, so it has to be removed there first, as for deleting.
- **An open pack keeps its credits.** Many licenses ask to name who made the icons. Its name in Studio can change, but not who made it or its license.
- **Changes show everywhere at once,** without a new version, because they do not change the icons. Published sites keep the license text they were published with until the next time.

## 2026-12-25 — SVG files become an icon pack in the browser

A pack that someone bought or drew is a folder of SVG files, which each tool writes in its own way.

- **The browser reads the files,** and the server only checks the result, as for open packs. Cleaning thousands of files does not fit in one request.
- **SVGO and Iconify's tools do the cleaning,** since they know what design tools write. Our own check of what an icon may have stays the last word.
- **Icons with one color follow the text by default.** Most packs are drawn in black or a dark gray, which would not show on a dark page. The person sees the icons first and can keep the colors.
- **The person says who made the icons and how they may be used.** We can't know that, and published sites have to come with it. A license file in the folder is kept with them.
- **An uploaded pack stays in its workspace.** Its license can forbid passing it on, so offering plugins to others will have to leave these out unless the owner says they may be shared.

## 2026-12-25 — A workspace adds open icon packs itself

Texivora came with two icon packs, and only a developer could add another. Iconify publishes more than 200 open packs in the format we already read.

- **The browser copies the pack,** and sends it in parts. Checking 200 icons takes a millisecond or two on the server, while a pack of 15,000 would not fit in one request. The server checks every part, so nothing depends on what the browser says.
- **A few bad icons do not refuse a pack.** Large packs often have some that use masks or references. Those are left out, and the person is told. The packs that come with Texivora are still refused as a whole, because we choose them.
- **Only the owner of a workspace adds and deletes plugins.** They change what all of its projects are offered. Designers install them in their projects.
- **The license is shown before adding,** and its text is kept with the icons, since published sites have to come with it.

## 2026-12-25 — Redirects work at once, and never replace a page

A site that moves to Texivora has old links in search results and on other sites. A redirect sends such an address to a new one.

- **A page always comes first.** Redirects are only looked for when the site has nothing at an address, so a wrong one can never hide a page, and visits to pages stay as fast as they were.
- **They are not part of a release.** Someone who finds a broken link should fix it right away, without publishing unfinished work along with it. Restoring an earlier release keeps them too.
- **One kind of pattern:** `/*` at the end, for everything below an address. That covers a blog that moved, and people can still see which redirect applies.
- **They are permanent (301),** so search engines pass on what an old address had. Browsers are told to ask again each time, so a mistake can still be corrected.
- **Anyone who can design the project can change them.** They decide what visitors see, like publishing does, while a domain also decides who owns an address.
- **An agent's redirects wait in its draft.** They start working with the app they belong to, once a person accepts and publishes it.

## 2026-12-25 — Articles are Markdown in a collection field

Text on a page was plain, so a site with long articles could not move to Texivora. A collection field can now be **Formatted text**, with headings, lists, quotes, tables, code and links.

- **Markdown is what is stored.** People who move a site mostly have it already, agents write it well, and it stays readable if we ever draw it another way. HTML was rejected, because it would have to be cleaned on every change and could still break a page. A format of our own would need its own editor before anyone could use it.
- **A field, and not an element.** Articles belong to content that people keep editing, and a page made for each item shows them. The text element that shows the value draws the article, so there is nothing new to learn or place.
- **An article takes its font, size and color from its element,** and everything in it is measured from those. One element styles all articles.
- **HTML in it is shown as words,** and links can only open what a page's own links can. An item is written by people who may not design pages, so it must not be able to change them.
- **Pictures are left out for now.** They would have to come from the project's library, so publishing knows which it needs and nobody deletes one that is in use.
- **`markdown-it` reads it.** It is maintained, safe unless told otherwise, and fast enough to run for each visit.

## 2026-12-25 — Icon packs and plugins can be made in Studio, after redirects

People should be able to use any icon pack and make plugins without a developer. It comes after what moving a site needs, as step 5 of the [agents and chat plan](../plans/agents-and-chat.md).

- **Private first.** A plugin belongs to its workspace, and only Texivora's administrator can offer one to everyone, until there is a way to review what others make.
- **A license decides what may be shared.** Paid packs often allow use on sites but forbid passing on the files.
- **Only plugins without code.** Running other people's code needs isolation, which is a project of its own.

## 2026-12-25 — Pages can have addresses of several parts

A page's address could only be one part, such as `/about`. A site that moves to Texivora often has pages such as `/work/notes`, and has to keep those addresses.

- **An address is still one text.** It has up to five parts with slashes between them. Pages have no parent page, so nothing has to be made for `/work` first, and moving one page never moves another.
- **A page comes before an item.** If a page has the address `posts/archive` and an item of `posts` is called `archive`, the page is shown. An item can get its address long after the page was made, and must not replace it.
- **Studio drops the slashes around an address,** since people paste them along.

## 2026-12-25 — Studio loads a screen when you point at its link

Opening a project took a second on an ordinary connection: its code, its list of pages and its page were loaded one after the other, and only after the click. Now the click finds them loaded.

- **Pointing at a link loads its screen,** for every link in Studio. Loaders only read, so a link that is never clicked costs a few small requests.
- **The editor's code loads while Studio is idle,** except on phones, which cannot edit.
- **The project list names each app's first page,** so the page loads without its list first. Only people who can design get it.
- **Moving around Studio does not wait for the session check.** It runs beside the navigation, and Studio reloads if someone else is signed in or nobody is. The server still checks every request, so this never decides what someone can read.
- **Browsers keep built files for a year.** Their names change with their content.
- **A project shows its frame at once** when its page is not there yet, as after a click without pointing first. Its sidebar and header need nothing more from the server, and the page's shape fills the rest.
- **The SQL parser and the drawing library belong to the editor.** Every screen used to download them, because the tabs and the sidebar's preview shared a file with something that needs them. Code that every screen shows must not import the query helpers or the project tools directly.

## 2026-12-25 — An agent builds a new app inside a draft

An agent can build an app and its pages in a draft on the server. The person then looks at all of it, and accepts or discards it.

- **Only new Web apps for now.** A new app conflicts with nobody, so there is nothing to merge. Changing saved pages through a draft comes later.
- **Small edits instead of whole pages.** An agent adds, changes, moves and removes elements by ID. Edits made together either all work or none do, and a refusal names the element. The format is the stored one without what has a usual value, so what an agent writes is what it reads.
- **A box from an agent has no color until it gets one.** Studio draws shapes without a fill in gray, which suits drawing by hand. In the first trial it put gray behind every stack.
- **Two edits at the same time are both kept.** Agents call several tools at once. An edit names elements and not a revision, so the later one is made again on the page the earlier one left.
- **The draft is checked as it is built,** so an agent learns of a missing color, icon, image or page when it can still fix it, and not when the person accepts.
- **People accept what they saw.** If the agent changed the draft after they opened it, they are asked to look again.
- **The draft is a working site,** shown as a release is, with links that work. A person judges a site by using it, and a list of changes says little about a new one.
- **Accepting never publishes,** and an agent can neither accept nor discard. (Since then, a person can let an agent save its own draft, as the first entry says.)
- **A draft has components of its own.** They are offered only in the new app, and join the project's when it is accepted. If the project has one of the same name by then, the new one gets a number. The project's own components stay as they are, since other apps use them.
- **A draft has collections, items and variables of its own too.** Its variables can also read the project's collections, but the draft never changes those. All of it joins the project along with the app, or none does.
- **Accepting publishes the items.** The person has seen them on the pages, and an app whose lists are empty until someone publishes 50 items one by one is of no use. The app itself still waits for the person to publish it, and no other site can show a new collection. The items are also copied to the development data, so Studio shows the same pages.
- **An agent writes values by the names of fields, and queries as SQL.** It never sees field IDs before it needs one to show a column. The query is parsed and checked as Studio does it.
- **A collection that lost its address is not renamed.** If the project got one at the same address, the person is told, because the addresses of pages depend on it. The agent can give it another.
- **A project without a Backend gets no collections.** The agent is told so. Adding a Backend stays the owner's choice.
- **A draft has images of its own.** They join the library when the draft is accepted, and are deleted with it otherwise. Adding them to the library right away was rejected, because it would keep what nobody wanted.
- **Files are uploaded with a command.** An agent's model would have to write out a file to send it through a tool, which is slow and fails for all but the smallest. Agents without a shell can still add images by their address.
- **Up to 20 pages, 30 components, 10 collections, 200 items, 20 variables and 40 images.** Accepting copies pages and items inside the database, so it takes the same few queries for one as for all of them.

## 2026-12-25 — Claude on the web can connect too

People can add Texivora to Claude as a connector, on claude.ai and in its apps. It is the third approved agent, after Claude Code and Codex.

- **Approved like the others,** with our copy of its identity document. It is a different document from Claude Code's, so someone can connect both and disconnect one of them.
- **Its access lies with Anthropic,** because Claude calls Texivora from Anthropic's servers and not from the person's computer. What it can do is the same as for any other agent.
- **An agent we do not know gets a page** that names the ones that work. Before, the person saw an error in JSON. Letting any agent ask for access is still rejected.
- **Everyone on claude.ai shares Anthropic's addresses.** Tokens can be requested 20 times a minute from one address, which is enough for now and has to be raised once many people use it.

This adds to "Only approved agents can connect at first" below.

## 2026-12-25 — Fewer tests, for what breaks

The browser suite took 11 minutes locally. Many tests checked that something rendered, how it looked, or a rule that another test already covered, so they cost time on every change and rarely found a fault. 28 test files and dozens of single tests are gone, and the longest browser tests are shorter. 44 browser tests remain, and take 5 minutes.

- **What stays** is logic, and what is costly when it breaks: permissions, keeping customers apart, saving and conflicts, publishing, and database changes. Every integration test stays.
- **Some screens have no browser test now,** such as custom domains, settings and archiving parts. Their rules are still tested in the backend. A fault in only the screen can reach `main`, which is acceptable because it cannot lose data or give access.
- **No separate group of polish tests.** CI used to skip browser tests marked `@polish`. Those tests are deleted, so CI and `pnpm test:e2e` run the same ones.

This replaces the `@polish` split in "Run browser tests once per change" below.

## 2026-12-25 — One browser takes the screenshots of every size

An agent gets a page on a phone, a tablet and a laptop from one call. Before, each size was a call of its own.

- **Cloudflare's free plan allows few browsers.** It allowed one screenshot in 10 seconds, so three sizes took at least 20. Now one browser opens the page once and is set to each screen in turn, which adds a fraction of a second for each. The next call may have to wait 20 seconds for another browser, and Studio waits for the agent.
- **`@cloudflare/puppeteer` drives it,** which is Cloudflare's own library for this. The simpler single requests cannot take pictures of several screens, and Cloudflare's way to send a script does not work on a developer's computer. The Worker only loads the library for a screenshot.
- **No pool of open browsers.** A browser costs time for as long as it is open, and 10 minutes a day are too few to leave one waiting.

This replaces "one screen for each call" below.

## 2026-12-24 — Agents see pages through Cloudflare's hosted browser

An agent can take a screenshot of a saved page on a phone, a tablet or a laptop, and gets a list of what to look at with it.

- **Cloudflare's own browser,** because Studio already runs there: it is one binding, with no key and no other company that sees people's pages. Its free plan has 10 minutes a day, and the paid one 10 hours a month and then $0.09 an hour. A screenshot takes a few seconds.
- **Studio sends the page instead of an address.** The browser gets one document with everything in it, and can load nothing. So an unpublished page needs no secret address that could leak, and an agent cannot send the browser anywhere.
- **The page is drawn as it would be published now,** with the same renderer and the published content, and not as the editor shows it. What an agent sees is what visitors would get.
- **Warnings come with the picture.** Models miss small faults in one, and a measured fault has an element to change. A list that is often wrong would be ignored, so it only has what can be measured with certainty: words on an image are not judged.
- **One screen for each call, and at most 1,600 pixels.** Models shrink larger pictures until their text cannot be read.
- **An agent can try a theme on a page** before proposing it, by giving the whole theme. Nothing is saved.
- **60 an hour for each workspace owner,** so one agent in a loop cannot use up everyone's time.

## 2026-12-24 — People say what they want from their agent

The prompt for an agent asked it to match the code in the folder it runs in, and nothing else. The dialog now asks what the theme should look like, and puts the answer in the prompt.

- **One field instead of a choice of sources.** Someone can describe a look, name a website, point to their code, or mix them, as they would in a chat. Left empty, the prompt has the agent ask.
- **Agents read a website through Texivora,** with the `read_website` tool. Agents that opened a site themselves got its text without its styles, and filled in the colors from what they remembered. The tool uses the reader of the website import, with the same limits. It answers with what the page is drawn with and the first values its stylesheets name, because some name hundreds.
- **The prompt names the project instead of giving its ID,** as a person would, and the agent finds it with `list_projects`. The name is only there for the workspace's owner, who chose it: an agent takes the prompt as the person's own words, and nobody else's belong in it. For someone who was invited, the prompt says that it is one of their projects, and the agent asks when there are several.

## 2026-12-24 — Agents read outlines, and one part in full

An agent gets a page or a component as a line for each element, and asks for one element when it needs all of it. A tool also gives it a guide to how Texivora works.

- **Text instead of JSON.** An outline of a small landing page is less than half as long as the page itself. It keeps the element IDs, and the names that elements store, so what an agent reads is what it later changes.
- **Names stand beside IDs** for variables, columns, props and components. An ID alone would cost the agent another call to understand.
- **The guide is a tool, not a resource.** Agents call tools on their own, while many never look at a server's resources. A few lines sent on connecting tell them that it is there.
- **No permission of its own.** Reading pages and content belongs to seeing a project, and the question someone answers when they connect an agent says so.

## 2026-12-24 — The import steps give people a prompt for their agent

Choosing **For your agent** in the theme import shows a prompt to paste into Claude Code or Codex. The dialog then waits, and opens the theme at the review step once the agent proposes it.

- **One prompt does everything,** also for someone who never connected an agent: it says how to connect, so it does not matter which agent they use or what it already has. The commands are there too, for people who would rather run them.
- **The dialog asks Studio for the newest proposal** every three seconds, only while it waits and its tab is visible. A lasting connection would be more to keep working, for something people do once in a while.

## 2026-12-24 — An agent proposes a theme, and a person saves it

A connected agent can read a project's theme, check one and propose one. A proposal is a draft: it is kept apart from the saved theme, and opens in the import steps that files and websites already use.

- **Drafts are general, though only themes used them at first.** A draft holds one row for each document it changes, with the revision it started from, so pages, components and data can join later without a second system.
- **The review shows only what the agent changed.** An agent sends the whole theme back, because that is simpler to get right than a list of edits. Taking all of it would also put back values the person has changed but not saved, so even a color that changed only for light keeps its unsaved dark value.
- **An outdated proposal is refused, not merged.** Once the theme is saved again, the proposal no longer opens and the agent has to start from the new one. Merging would have to guess whose value wins.
- **Tokens are never renamed or removed,** as with any import, because pages use them. The agent is told when its theme does either.
- **Checking is a tool of its own,** and says when text would be hard to read. An agent cannot see the theme, so it needs this before it proposes.
- **One permission covers every proposal,** `drafts:write`, since none of them changes anything by itself. Saving directly will be a separate one.
- **Proposals end by themselves:** after seven days, or when the person has twenty newer ones in that project.

## 2026-12-24 — A person connects an agent by signing in

An agent gets access through OAuth: the browser opens Studio, the person signs in to their own Texivora account and chooses whether to allow the agent. It then acts as that person. Better Auth's MCP plugins do the sign-in, and [security](security.md#agents) has the rules.

- **We keep copies of the approved agents' identity documents.** An agent names itself by the address of a document. Better Auth's way of reading it safely does not run on Workers, and one of the hosts turned a local Worker away. A copy needs no network, and nothing changes about an agent until we have looked at it. The cost is that we must update a copy when its agent changes.
- **Studio asks every time,** also for an agent that was connected before. An approved agent's address is public, so any program on the person's computer can claim it. Better Auth would skip the question the second time and let such a program in silently. The question says to allow it only if they just started it themselves.
- **Disconnecting works at once.** Better Auth's own access tokens stay valid until they expire, even without the consent. So everything an agent holds names the connection it came from, and each call checks that the connection still exists. Comparing times instead let a code from before the disconnect work after connecting again.
- **A password reset disconnects every agent,** since whoever knew the old password could have connected one.
- **Better Auth's other OAuth routes are closed.** Some let any signed-in person register an agent, which would get around the approved list.

## 2026-12-24 — Subscriptions stay in people's own agents

People can use Texivora by asking for it, from their own agent over MCP and later from a chat in Studio. Both use the same tools, themes first. The [agents and chat plan](../plans/agents-and-chat.md) has the steps.

- **A Claude, ChatGPT or Grok plan stays between the person and the provider's own agent,** which calls Texivora's tools. Texivora never sees that login or carries its model requests. Offering those logins inside Studio was rejected: Anthropic does not allow it, and OpenAI limits it to selected partners.
- **The chat uses OpenRouter:** free models with a daily limit per person, then the person's own OpenRouter account.
- **Only approved agents can connect at first,** Claude Code and Codex, then Grok. Letting any agent ask for access would make a convincing fake easier.
- **Building pages from an agent comes before the chat.** Moving an existing website into a new app is a real job that needs no chat, and it shows which tools are missing.
- **Agent work has a draft of its own,** which can span the theme, pages, components and data. Saving into the real pages was rejected: it can auto publish the site and conflicts with anyone editing.
- **Fine-tuning waits** for test tasks that show whether better tools and instructions are enough.

## 2026-12-24 — CI runs its checks side by side

A full run took 15 to 17 minutes: about 5 minutes of checks, then about 9 of browser tests on one machine. The target is now under five minutes. Choosing the checks is a job of its own that installs nothing, and package checks, integration tests and browser tests start together after it. Browser specs are split between up to six machines by how long each takes, so a small change still uses one. This replaces the single browser job, and reverses the choice of one machine over several.

- **It uses more minutes for less waiting.** Each machine repeats about a minute of setup, so a full browser run costs roughly 16 Blacksmith minutes instead of 10, from the free 3,000 a month. Browser tests also no longer wait for formatting and types, so a run that fails those has already started them.
- **Each browser machine builds the apps itself.** A build takes about 15 seconds; waiting for another job to share one takes longer.
- **Integration tests run two files at a time.** Vitest leaves one core free, so on a two-core machine it ran them one by one.
- **AI release notes have a time limit.** One request takes at most a minute, and after two minutes the versions left say "Fixes and improvements". A model that did not answer once held up a release, and the runs behind it, for 18 minutes.

## 2026-12-24 — Publishing is a popover, and a site has its own pages

The Publish dialog held three jobs: publishing, which happens often, connecting domains, which happens once, and going back to an older release. Publish now opens a small popover with only the first: where the site is, whether it is up to date, publishing it and auto publish. It links to **Domains** and **Releases**, two pages beside each other. Unpublish is on Releases, asks first, and makes an older release live there too.

A settings screen with its own sidebar was considered and left out, as it would put a second navigation around two pages. The Domains page is only there for people who manage the project, in a Studio that can connect domains; anyone else who opens its link gets Releases.

## 2026-12-24 — A collection is its own route

The Data screen follows the Plugins screen: the collections are its default state, and one collection is its Detail states, which the routes take from the same resource config. The loader of `data/$collectionId` answers a wrong link with a 404, after reading the collections again in case it is new.

`data`, `data/query` and `data/variables/$variableId` name no collection and show the first. They share one pathless route, `_first`, because separate routes would remount the collection when a query opens or closes and lose the item being edited.

## 2026-12-24 — A plugin's page is its own route

The Plugins screen and the page of one plugin are states of one React Layout, as the workspaces and a workspace are: the list is its default state, and the page is its Detail, DetailLoading, DetailError and DetailNotFound states. The routes take them from the project screens' resource config, so the router picks the state, and the loader of `plugins/$pluginId` answers a wrong link with a 404. The list stays in reach beside every one of them. The detail states share a frame with regions of its own, because a plugin's header differs from a screen's toolbar. The components live beside the route instead of in the project's shared folder. The screen has no toolbar, since its tab and the sidebar already name it.

## 2026-12-24 — Plugins describe themselves

What a plugin's card and page show comes from the plugin, through the plugin SDK, and not from Studio. A description is content only: sections of text, facts and the plugin's own icons by name. The SDK adds what follows from the plugin's fields, such as its license, and its React package draws the sections with the host's components. A new kind of plugin therefore needs no screen of its own in Studio.

A description never holds markup, because Studio would have to trust it. Icons are named, and their drawings come from the pack through the same check as an install. Installing, its progress and removing stay in Studio, which owns the permissions and the data.

A plugin's own icon is an image file in its package, which Studio serves and shows with an `<img>`, so nothing in an SVG can run or change the page. It sits on white in both themes, because a logo's colors are its owner's. The icon is optional: a plugin without one shows its initials. The links to its website and its source code come from the plugin too, each with an icon file that Studio serves the same way.

## 2026-12-24 — Plugins install in the background

Installing a plugin starts work that goes on after the response, so a large one does not hold the screen. Progress and failures belong to one place at a time: the plugin itself while the project's Plugins screen is open, and the notifications otherwise. There are no toasts for either, or for removing.

Installs have their own table instead of using `background_jobs`, whose rows need a collection, a field selection and an AI quota. They run in the Worker's `waitUntil` rather than a Workflow: the work takes seconds, every stored file can be written again safely, and the scheduled handler goes on with one that was cut short. A project keeps one row per plugin, which a retry replaces.

## 2026-12-23 — A custom domain is proven before it is served

The server claims, proves, connects and serves domains, and Studio offers them on the site's Domains page. The production setup is not done yet, so there Studio leaves them out. Someone publishing a site can do nothing about it, so the reason is in the logs: `site_domain.unavailable`, with the names of the missing settings. The [custom domains design](../plans/static-site-essentials.md#custom-domains) has the details.

- **DNS that points to us is not proof.** Records outlive the sites they were made for, and a stranger could take over such a domain by adding it to their own project. The owner proves a domain with a record that holds a random code for that one site, before Cloudflare is asked for anything.
- **One record does both.** The code is part of the host the CNAME record points at, so pointing the domain at us also proves it, and an old record proves nothing for another site. A TXT record with the same code is only for domains without `www` and for providers that hide the CNAME.
- **Nobody has to press a button.** The scheduled checks look for the record by themselves, often at first and less later. **Check now** is only there once they have slowed down.
- **The server looks the record up,** with two resolvers that have to agree. An unproven claim reserves nothing, and only one site can hold a proven domain.
- **Proof has to last.** A live domain is checked daily. A lookup that fails changes nothing; a code that is gone ends in the domain no longer being served.
- **Letting go is recorded by the database.** A trigger lists the domain for removal from Cloudflare whenever a site stops holding it, whichever way that happens, and nobody connects it again until it is removed. Cloudflare is asked by domain rather than by a stored ID, so a hostname that a stopped run left behind is found too.
- **What Texivora does by itself has its own record.** `system_events` holds the scheduled changes and why they happened. Audit events always name the person who asked, and nobody asked for these. A separate table also leaves the append-only audit log as it is.
- **Cloudflare custom hostnames** on the sites zone connect domains and issue their certificates, so the sites Worker keeps serving every site.

## 2026-12-23 — Hover is part of an element's appearance

Choose **Hover** beside **Appearance** in the inspector to change an element's fill, text color, opacity and border while the pointer is on it (page document version 24, renderer version 19).

- **Not one of its states.** A state follows data and only one shows at a time, chosen when the page is drawn. Hover happens in the browser and combines with any of them. As a part of the appearance it follows size classes, states and component copies like every other look. Each of them replaces the hover design as a whole.
- **Only looks that move nothing.** Size, spacing, type and corners stay out, so a page never shifts under the pointer. A border of another width is drawn over the element's own instead of taking room.
- **Inside something that opens, elements change with it.** A linked card takes the pointer for everything in it, so its title can change when the card is hovered.
- **A text color can be inherited.** **Inherit from parent**, in the menu beside a text color, takes the color of the element around it, in the normal look or on hover only. An element that inherits on hover changes when the hover design around it shows, linked or not, or a title with a color of its own would keep it while its card is hovered.
- **Plain CSS.** Published pages still run no script. Reaching an element with the keyboard shows the same design, and touch screens, which keep the last touched element hovered, leave it out.
- **Web only.** Other targets have no pointer to follow and can ignore the field.
- **A page has none,** since the pointer is always on it. A component's outermost element does.
- **Links on words** keep the look of their text. A look for them alone is not part of this.

## 2026-12-23 — Words of a text can be links

Select words while editing a text on the canvas and choose **Link**. They lead anywhere an element can: a web address, a page, a section, an email address or a telephone number (page document version 23, renderer version 18).

- **A piece of the text, not a range over it.** A text already holds words, values and props as pieces in order, so a link is one more kind of piece, with its words and its action. Ranges would have to be moved on every edit and whenever a value changes length.
- **Words only.** A link holds no values or props yet. A whole element can already lead where its data says.
- **Every action is found in one place.** `nodeActions` and `mapActions` cover an element's own action and those of its words, so publishing, components and copied apps treat both the same. A link to a page that was not copied with its app becomes plain words.
- **Underlined, in the color of its text.** It has no look of its own yet.

## 2026-12-23 — Pages name their icons, and releases keep the drawings

An icon element stores its pack and name. Studio draws it from the installed pack, and publishing writes it into the page as SVG.

- **The page has no drawing of its own.** Markup in a saved page would have to be checked on every save; a name only has to be looked up in a pack that was checked when it was installed.
- **A release keeps the icons it shows,** so it keeps working after a pack is removed or upgraded.
- **Icons are inline, not a font or a sprite.** A page loads only what it shows, and an icon takes the element's color.
- **Publishing refuses an icon it cannot find** and names the pages, as it does for images.
- **A pack in use cannot be removed.** The refusal names the pages and components whose own designs show its icons, since those are the places to change. A page that only shows one through a component's copy is not named.
- **A site carries the licenses of its icons,** in one text file. Lucide's asks for its notice with every copy, and a published page is one.
- **Without a label an icon is decoration.** A linked icon's label names the link.

## 2026-12-23 — Icon packs are installed per project and pinned by their contents

A project can install Lucide and Simple Icons from a Plugins screen. The packs are plugins that only contain data, declared through the plugin SDK like anyone else's would be.

- **Catalog files are static files of Studio.** Simple Icons alone is 4.8 MB, too much for the Worker's own code.
- **An installed pack is a checked copy in R2,** named by the fingerprint of its contents. A later catalog can drop or change a version without changing what a project has, and projects with the same version share the copy.
- **The whole pack is checked when it is installed.** Markup is rebuilt from an allow-list of drawing elements, and one icon that does not pass refuses the pack, so nothing after it has to ask whether an icon is safe.
- **Stored in groups of 200,** so showing a few icons does not read a whole pack.
- **Installing the same plugin again changes nothing.** An upgrade will be its own action, chosen by the owner.
- **Brand logos carry a note** that they are trademarks of their owners. The license of a pack covers its files, not the brands.

## 2026-12-23 — A theme can be imported from a file

The theme editor imports a theme exported from Texivora, design tokens in the W3C format, or a CSS file's custom properties. It compares the values to the theme, puts the chosen ones in the draft, and only a save changes the project.

- **Compared by token, not by value.** A file can hold dozens of values, but a theme has a few roles. The comparison lists the roles with a suggested value for each, and one switch adds the rest as new tokens.
- **Suggestions follow names,** such as `foreground` for text, since that is all most files say. A theme from Texivora says which role each value has, and which colors its site is published in. A token without a role is found again by its name, so importing an updated theme updates the tokens it added before.
- **No token is ever removed,** and tokens keep their IDs and names, so pages follow the new values.
- **Without a dark version, dark colors stay.** Using the light ones for both would make a dark site light.
- **Fonts become the closest one Texivora offers,** and the comparison names it.
- **What a theme has no place for is listed,** such as shadows, instead of being guessed at.
- **Read in the browser, in a package of its own,** `@texivora/theme-import`. The file is only parsed as text: no style is applied and nothing in it is fetched. The website import will use the same package on the server, so work per file is limited. `css-tree` parses stylesheets and `@csstools/css-calc` works out lengths; both load only when a file is chosen.

## 2026-12-23 — Elements of a stack can stay in view

**Stay in view** keeps an element in the window while what holds it scrolls past, at a set distance from the top (page document version 21, renderer version 16).

- **A setting of its own,** `sticky: { top }`, not a third kind of `position` as planned. The element still flows in its stack, so everything that asks whether an element is placed keeps the right answer. `false` lets it scroll away in one size class or state, which an override could not say with a missing value.
- **It scrolls away where its row is split.** Phones turn rows into columns, and tablets may wrap them, so a side column that stayed in view would cover what is now below it. The owner can turn it back on for that size.
- **Room to move.** In a row it is as tall as its content and starts at the row's top. When its container ends where it does, the inspector says it cannot move yet.
- **Taller than the window,** it is limited to the window's height, or that of the frame it scrolls in when that is set in pixels, and scrolls inside, unless its height is fixed, which is kept as drawn.
- **The window scrolls the page.** The box around a page's elements no longer scrolls on its own, and frames that hide what overflows use `overflow: clip`. Both would otherwise hold on to elements inside them. A frame that scrolls still does: elements inside stay in view within it.
- **Links to a section stop below a header that stays in view,** through `scroll-padding-top`, at most 320 pixels. Published sites have no script to measure a header with, so the renderer estimates one sized by its content for the narrowest window of each size class, rather too tall than too short: a link may stop a little further down, never beneath the header. Preview measures it.

## 2026-12-23 — Erasing a field warns about the releases that use it

Erasing a removed field's values cannot be undone, and an older release that uses the field then reads it as empty. Studio lists those releases before the last click, by app and with the live one marked.

- **Used, not merely read.** Studio writes `SELECT *` for a new variable, so nearly every release reads every field. A release is listed only when its pages show the field, its queries filter, sort, group or join by it, or an item's page is titled with it.
- **Worked out when asked,** from the source kept with each release, rather than recorded when publishing. Erasing is rare, so this needs no new column and works for releases that already exist. At most 100 releases are read, live ones first. The rest, and any that cannot be read, are counted as not checked instead of being left out.
- **It warns and does not block,** because erasing exists for data that must go.

## 2026-12-23 — Pages that depend on the visit are rendered when visited

Most pages are files, rendered when the site is published and again when their data changes. Two things cannot be known then: the search parameters in a visitor's address, as in `/events?type=music`, and the time, which moves a query such as "from today on" while its data stays the same. The sites Worker renders those pages when they are visited.

- **Nothing to set.** Texivora reads it from the variables a page uses, so there is no loading choice to understand. A page is still a file for a visit that gives none of the parameters it reads; that file holds what the page shows with them empty, which an exported site also shows.
- **Only the release's own queries run,** with the visitor's values bound as parameters, over published items of the release's project. The Worker reaches the backend through `@texivora/backend/sites`, which exports that and nothing else.
- **Reused for a minute, until the data changes.** Rendered visits are kept in Cloudflare's cache under the release, the page, the parameters it reads and a name for the data that every update replaces. Other parameters, such as a newsletter's, share the same copy. The minute bounds how far a page that reads the time falls behind. Dates are UTC, as everywhere in queries.
- **A query that fails for one visit** shows the nearest Error design, or the app's Error page with a 500 status. When publishing, it still refuses the release.
- **Images become public only when a page shows them.** The Worker cannot read the image library, so images a visit may need are kept with the release's source, which nobody can fetch: the design's own and those of published items in the collections such a page reads. A visit that shows one publishes it under the name of the data, and it stops being served when the data changes.
- **Styles are in the markup** of a visited page, as no file holds them. The content security policy allows them by their hash, so nothing else inline can run.

Sites published before this keep the files they have until they are published again or their data changes.

## 2026-12-23 — Every web app has a Not found and an Error page

They are listed under the app's pages from the start, and a site always has both: until someone opens one, it shows a default design. Opening one makes the page with that design, and deleting it brings the default back, so there is nothing to set up and no migration.

- **One of each, kept by the address.** They are stored with the slugs `_not-found` and `_error`, which no person can choose and which are unique in an app. Studio shows no address for them, links cannot lead to them, and neither can become Home.
- **Not found** answers unknown addresses with a 404 status. That includes an item page whose item is gone.
- **Error** answers with a 500 status when the sites Worker fails to read a page. Publishing already refuses a page whose data fails, so only a page rendered for a visit can have a failed query to show. If the Error page cannot be read either, or no release can be found, the platform's plain message shows.

## 2026-12-23 — Published pages scroll only when their content needs it

A published page is as tall as the window and grows only for content that reaches further. The canvas frame's height used to count as content, so nearly every page scrolled, because a desktop frame is 1024 pixels tall and most windows are not. The frame is a place to design in; what sits below it still counts.

## 2026-12-23 — A list says how its copies share the space

**Connect data** sets the direction, whether copies wrap, how many go in each row or column, how many rows or columns show, how many are in view when they do not wrap, and whether what does not fit shows, hides or scrolls (page document version 20). Rows times copies per row is stored as one limit on the list rather than in the query, so two lists can share a variable and show different amounts. A list set to scroll sideways keeps its line on phones; others stack. A Worker from before version 20 cannot read documents saved after it.

## 2026-12-23 — Date fields can fill themselves in

A date field's settings say whether it is filled in by hand, when an item is created or when it is first published. **Published on** in the Posts starting point uses the last. The date is an ordinary value: it shows in the form, can be changed, and is not touched again once it is there, so publishing an edit keeps the first date. On a published item an empty date is one someone cleared, so it stays empty; an item taken off the site fills it in when it is published again. The browser sends the day where the person is, because the server's UTC day is already tomorrow on an American evening. Samples keep their made-up dates, and collections made before this keep their dates by hand until someone changes the field. A Worker from before this change cannot read a collection with the setting, so once one is saved, the release that added it is the oldest supported rollback target.

## 2026-12-22 — A page can be made for each item of a collection

First part of step 3 of the [static site essentials plan](../plans/static-site-essentials.md). **Publish as** in the page's details publishes a page once, or once for each published item of a collection, at an address such as `/posts/hello-world`. Choosing a collection makes an ordinary variable for the page's item, so its values are inserted, linked and queried like any others, and **Showing** picks the development item the canvas shows. The sample is never published.

- **Rendered ahead, for up to 1,000 items.** Sites stay static, and pages come and go with their items through the same update that lists follow. An item without a published page is Not found. More items than that are refused when publishing, naming the collection, instead of leaving some out.
- **A link needs no setting of its own.** **Go to page** opens the page of the item the clicked element shows. A list that has the link hands it to each row, because the list has no item. A row whose query leaves the item's address out has nothing to open, so it has no link.
- **Home stays one page**, because it is the site's own address.

## 2026-12-21 — Dynamic UI starts with the component design

Draw and style the design on the canvas, turn it into a component and create placeholders owned by that component. A new placeholder has a name without a declared type. Its placement chooses how a value is drawn or used. A copy's floating action bar connects a data source, opens its query for filtering and sorting, and maps result fields to placeholders. One copy can show the first result or repeat for each result. Existing typed props and collection lists remain readable. Frame sizing and overflow determine how the design fits and scrolls.

## 2026-12-21 — Collection lists use the page query and layout contracts

The list inspector writes sort, filter and limit through the query flow. The same variable feeds the editor and published site, and advanced queries open in the query editor. The `today` operand is evaluated as a UTC date when the query runs. Page document version 16 stores grid columns on a horizontal layout and lets list item images and buttons read their source or destination from the current row. Version 15 documents remain readable and no database migration is required. A list shows its configured Empty, Loading or Error design once when that state applies.

## 2026-12-21 — The commit hook checks what the commit affects

The commit hook ran every package's checks and every browser test on every commit, so a commit of only plans took as long as one that changed the editor. It now passes the staged files to `resolveAffected`, which CI uses to choose what a pull request affects, and runs the same commands for that selection. Docs, plans and changesets run only the script tests and the formatting check. Each commit is checked against the whole tree, so what earlier commits on a branch affected was already checked when they were made. The hook still runs browser tests for a stacked branch, which CI skips until it targets main.

Only the tests a change affects run, in the hook and in CI. Unit and integration tests run when they import a changed file, through Vitest's `--changed`, which follows the import graph across packages; a changed migration, stylesheet, manifest, config or root file is not imported by tests, so it runs every test of the affected packages. Browser specs cannot be traced through imports, because they drive the app in a browser, so `tests/e2e/coverage.mjs` lists the source files a spec covers. A changed file runs every spec that claims it, and a file that no spec of its own app claims runs that app's whole browser suite, so a missing entry costs time and never coverage. A changed spec runs alone. The website's spec claims Studio's sign-in page, which it opens, instead of running with every Studio change. A browser run in the hook reuses an app's build only when that commit's checks built it, so a commit that changes only a browser test builds the apps again rather than testing another branch's build. A commit of only deletions, which lint-staged skips, runs the same check directly.

## 2026-12-21 — Plans say where to continue

`plans/README.md` lists every plan with where it stands and names the next pull request under **Continue here**, so an agent with no other context can pick up the work. Each plan keeps a Status section, and every pull request that finishes a step updates both. Work that a plan described but moved elsewhere, such as the Not found pages moving from the components plan to step 3 of the static site essentials plan, is recorded where it moved, so no step is left orphaned.

## 2026-12-20 — Pull requests show what changed on screen

A pull request that changes something a person can see carries screenshots of each step a reviewer would try, so the change can be judged before it is run. Agents capture them with Playwright through the browser test servers and push them to the `pr-screenshots` branch, one folder per pull request. That branch shares no history with `main`, so the images never enter the source tree, and CI only runs for `main` and pull requests, so pushing to it runs nothing. AGENTS.md, CLAUDE.md and the pull request template say the same.

## 2026-12-20 — A container can be a list again, made from a collection

First part of step 2 of the [static site essentials plan](../plans/static-site-essentials.md). A container with `list` (page document version 15) repeats its contents for each row of a variable. The canvas toolbar's **Collection** button picks a collection and adds such a list in one step, with a variable of all the collection's items scoped to the page and a first item showing its title field and one more. Version 14 pages read unchanged; version 13's container lists stay dropped, because they named a variable on a container without a collection or a first item.

A list repeats everything inside it rather than only its first child, so an item is just the container Studio starts it with, which can be restyled or replaced. Image fields are not added yet, because an image element still needs a library image of its own; dragging fields comes with that.

## 2026-12-20 — A collection is shown by dragging its fields

Showing a list of items took a query, a component with props, a copy and a fill. That is too much to ask before a page shows anything. The [static site essentials plan](../plans/static-site-essentials.md) now has a step before page-per-item pages: a collection is added to a page as a list whose first item already shows some fields, and its other fields are dragged where they should show, as elements of their own or inside text with other fields and words. Which items show is chosen without SQL. An item is anything built in it, not a fixed card. Components and fills keep working and use the same expansion. Steps after it move down by one.

## 2026-12-20 — CI deploys the sites Worker

The sites Worker was deployed by hand, so a merged change to how sites are served could sit undeployed. CI now deploys it like Studio and the website, whenever a change reaches it since its `deployed/sites` tag. It goes after Studio, whose deploy applies migrations, and applies any pending ones itself first, so it never reads release tables that are not there yet. Its smoke test asks for an address no site can have and expects the platform 404. It has no browser tests of its own.

## 2026-12-20 — A release is rendered again in place when its live data changes

Publishing now draws pages with their data: lists repeat their component once for each row, linked values are written into the elements, and each element shows the state its data puts it in. Queries read only the published values of the project's live items, through a statement that is separate from the one previews use, so drafts and development items cannot reach a page.

A release that shows live data keeps what it was made from (pages, components, theme, variables and the collections' fields) in the sites bucket under `release-sources/`, which the sites Worker never serves. When an item is published, taken back, deleted or given a new address, or a field or collection changes, the live releases that read the collection are rendered again from that source. The pages are a cache, so they are replaced in place instead of making a new release. Each such page names its stylesheet by its contents, and the one it replaces is kept for one more render, so a visitor never gets markup without its rules. After writing, the data is read once more, so the last of two renders at once leaves the newest data.

- **Rendered within the request that changed the item**, not in a queue. The person who published it sees at once if the site could not follow, and the item is saved either way. A queue can come when sites grow.
- **Earlier releases are rendered again when they go live or are opened in Studio**, not on every change. Their version addresses send visitors to the live site, because they could otherwise keep showing an item that was deleted.
- **What an item no longer shows is removed from the release**, images included, because its address would otherwise keep serving it. Images the design itself uses are also kept with the release's source, so they can return after the library image is deleted.
- **Going live needs the release's collections.** Restoring a release whose collection was deleted is refused, naming it, instead of showing an empty list. A field whose type changed is read as the type the release was published with.
- **A release records a hash of each variable it uses**, so Publish says when a changed query or value is not live yet.
- **Publishing refuses** a page that uses a value its variable no longer returns, a query that fails or returns more than 1,000 rows, and a page whose lists draw more than 5,000 elements. Cutting lists short without saying so was rejected.
- **Variables that read the page's address have no value yet.** Their elements keep their own content, as before, and their samples are never published. Pages with path parameters and loading on each request come next.

## 2026-12-20 — Lists are components filled from a variable

Step 5 of the [components plan](../plans/components.md) and step 1 of the [static site essentials plan](../plans/static-site-essentials.md). **Fill from** in a copy's action bar picks a variable. Props match columns of the same name; an image, link or show/hide prop also takes the only column that fits it. Anything else keeps the copy's own value, because a wrong guess is harder to notice than a missing one. Text props can format their column as linked text does.

A list shows one copy per item in a stack. The copy's size, place, look and states belong to the stack, and each item looks like the main design, so the Empty state covers the whole list. Turning **One copy per item** off shows only the first item, for a featured post.

The fill stores whether it repeats instead of reading that from the query, so a page draws the same way everywhere without first describing its queries. A variable that later returns one row shows one item.

When copies are drawn, a fill becomes the linked text and images pages already have, plus links and visibility that only filled copies use. Rows, states and formatting then work one way, and publishing can read the same result.

Containers no longer repeat their contents. Page document version 14 drops those lists on read, and Studio says so. Nothing had been published with data, so no site changes.

A copy inside a main design can be filled too, so lists can hold lists. Both read their whole variable: a list of only the current item's tags needs queries that take values from the row around them, which they cannot do yet.

## 2026-12-23 — A website's theme is read from what its page draws

Importing a theme from a website works out how the page's own elements are drawn from its HTML and CSS, instead of only collecting the values its stylesheets name. Many sites name hundreds of values, and the names seldom say which one is the background or the main button. A real browser would be more exact, but it would run other people's scripts and add a service to pay for. Sites that add their styles with script therefore give little, and the import says so.

The server does the download, so it only asks for public https addresses and looks each name up first through Cloudflare's public DNS. Studio's Worker sets `global_fetch_strictly_public`, so an address in our own zone gets the same security checks as any other. The address itself is not stored: the audit event says that a website was read, not which one.

## 2026-12-20 — Complete static sites come next, and icon packs are the first plugins

Building and hosting a complete static site comes before other builder work. The [static site essentials plan](../plans/static-site-essentials.md) lists what is missing and adds theme import, sticky elements and icons.

Icons come as installable packs rather than a built-in set, so people choose the ones they want. That makes icon packs the first real use of the plugin system, ahead of Notes: a pack is only data, so installing, pinning and removing plugins can be built before running other people's code has to be solved.

Every theme import, including one from an agent over MCP, ends as a draft that a person saves. An agent uses the same operations and permissions as Studio. Control of the whole builder by an agent is a later project.

## 2026-12-20 — Every changeset gets its own version

Changesets gives a package one bump for everything pending, by the largest change. After `main` had been failing for days, 22 features would have become a single Studio 0.18.0, so the version log no longer said what came when. `pnpm version:packages` now applies the pending changesets one at a time, in the order they were committed. Each gives the packages it names a version and a changelog section of their own, all in the one release PR. One release per changeset was rejected because each would need its own PR, CI run and deploy.

Versions released together share a commit, so their tags point at the same one: a version records a change, not a separate deploy. Packages that depend on a changed package get a patch version each time, so they count up faster. Every version still gets a tag and a GitHub release, and the deploy message lists all versions the merge added.

## 2026-12-19 — A merge reuses its PR's browser run even when main was failing

A merge to `main` reused its PR's browser run only on top of a validated `main`. Once one `main` run failed, `validated/main` stopped moving, so every later merge repeated all the browser tests on code that had just passed them, and one intermittent failure blocked deploys again. The merged tree being exactly the tested PR head is enough proof, whatever `main` did before, so the previous commit no longer has to be validated. The PR's run must instead have covered every app `main` still needs tested, which the check's name records, such as `Browser tests (studio, website)`. Squash merges and PRs behind `main` are still tested again.

Browser tests check that the interface works, not how it looks. Animation checks are gone, as are checks of where Studio's own controls sit, cursor styles and screenshots nobody compared. They broke on slow machines and deliberate redesigns without finding faults. What the editor does to a page, such as dragging, resizing and published styles, is still tested, as is whether a control can be reached. The commit hook and CI now run one list of commands from `scripts/ci.mjs`. The hook had its own, without CI's formatting and release checks, and formatting could not pass on Windows at all until every checkout used LF. Browser tests still have no automatic retries, because a retry would have hidden two real bugs: tab restoration (#166), and a linked value whose settings popover covered it while opening, so a double-click did not start editing.

## 2026-12-17 — Pages and components save as they are edited, and only publishing goes live

Edits to a page or a component's main design are saved two seconds after they pause, and at least every thirty seconds while they do not. With autosave on there is no Save button: the project bar shows **Saving…** or **Saved**, and Ctrl/Cmd+S saves at once. It is a personal setting in Appearance (`user_appearance.autosave`, migration `0028`), on by default. Turned off, the Save button and the prompt about unsaved changes work as before. Queries, the theme and collection data are still saved by hand, because half an edit of those is seldom worth keeping.

Autosave is an ordinary `page.save` or `project_components.save` with `autosave` set. The browser making the edits already knows what changed, so polling, server-sent events and WebSockets add nothing; they would carry other people's changes, which Studio does not show live yet. One save runs at a time, and edits made meanwhile go with the next one. Leaving the page, opening Publish, closing the tab or hiding the window saves first, so the discard prompt appears only when that save fails. A save that cannot reach Studio is tried again with growing pauses. Values that are not valid wait for another edit. A page changed elsewhere stops autosave until it is loaded again, so it never saves over someone else's work.

**An autosave never publishes**, even when the app has auto publish on, since it may hold half an edit. Auto publish follows saves made by hand, including the theme's. A release holds the whole app, though, so a save by hand would also put autosaved edits to other pages live. While the app has autosaved changes that no release holds, auto publish therefore does nothing and says why, until someone chooses **Publish** or saves the edited pages by hand. Autosaved edits to components always wait for **Publish**, because all components are saved in one document and a save of one says nothing about the others. Publishing older revisions of the edited pages instead was rejected: page addresses are not kept per revision, and older revisions can name images, tokens and pages deleted since. Releases record the components revision they were drawn from (migration `0029`). The server decides all this, not the editor.

Revisions would otherwise grow by one every few seconds. An autosave replaces the revision before it when the same person autosaved that one in the same run, a run lasts at most ten minutes, and no release was published from it. A publish that finds a revision it was built from replaced starts again from the latest. Revision numbers keep counting, so conflicts are found as before. Saves made by hand, the last revision before a run and revisions that were latest at a publish are kept. The trigger that makes page revisions permanent now lets only autosaved ones be deleted. Each run writes one audit event (`page.autosaved`, `project_components.autosaved`), with its first save.

## 2026-12-17 — Components are a project document, copies are page nodes, and a main design is edited in place

Step 4 of the [components plan](../plans/components.md). A project's components live in one versioned components document, saved in revisions like its variables (`project_components` and `component_revisions`, migration `0027`). Owners and designers save it through `project_components.save`, with a revision check, the design permission re-checked in the write's guard, and an audit event; anyone who can read the project can read it. Each component has a name, the apps it is offered in, its main design, which is a page document of its own, and its props. A component's apps must be the project's own. Archived apps stay in its scope, so restoring an app brings back its components, and a component offered in none of the project's apps is refused. A main design may link only the project's own variables.

A copy is a new page node type, `component`, so pages move to version 13. It names its component and gives values to its props, and takes size, place, appearance and states like any element. Elements of a main design bind their text, link and visibility to props through `bind`. Props come in three kinds for now: **text**, **link** (an address or a library image; an image bound to it draws the image and anything else opens the address) and **show/hide**. Variants and slots follow in step 6. A prop's default is what its element shows in the main design, so there is nothing separate to keep in step, and props no element uses are dropped when the design is saved. Unbinding an element keeps its prop until then, so undo brings the binding back with its prop.

Saving a page refuses a copy of a component that is not offered in the page's app, which also refuses another project's components, and the write is guarded on the components revision it checked. A copy the page already had, the same element copying the same component, stays valid, so taking a component out of an app does not stop its pages saving; a second copy is new and refused. Navigation inside a copy is checked like the page's own. An image or theme token that a main design uses counts as used by every page that copies it, so the library refuses to delete it and the theme lists the design where it is used. Publishing draws each copy as its component's main design as saved at that moment (`expandCopies`), with IDs of their own on the page; a copy of a deleted component publishes as an empty box. The kernel refuses designs that contain themselves or nest copies more than four deep.

**Make component** in an element's action bar saves the component at once and puts a copy in the element's place with the same ID, size and position. An element other than a plain rectangle is wrapped in a box, which becomes the design's root. **Edit component** opens the main design in the same editor, named in the URL (`component`) on the page's own route, so the canvas, inspector, undo, drafts and action bar work as they do for pages and **Page** goes back. The main design is saved over the latest components, replacing only its name, design and props, so changing a component's apps from its details at the same time is kept. A save is refused when the component itself changed since the editor loaded it, so nobody undoes another's change unseen. The canvas draws a copy's contents but does not let them be chosen or dropped into, except in preview, where they act as the page's own elements do. Their data, states and size-class looks resolve as the page's own elements' do. **Components** in the toolbar places a copy of one of the app's components.

## 2026-12-17 — States are automatic, chosen from the action bar, and Loading picks a loader

Step 3 of the [components plan](../plans/components.md). An element no longer needs a state added before it has one. The States menu in the selected element's action bar lists Ready, the built-in states that fit its data and its custom states: Loading and Error when it or anything inside it shows data, Not found when that data is a single row, and Empty when it repeats a list. Choosing one shows it on the canvas. A built-in state without a design shows what the element does automatically, and the first edit made in it gives it a design, so a builder designs a state only when they want it to look different. **Use the automatic …** removes that design again. **Add state…** adds a custom state with a condition, set in the same menu, with its order, Show in and the changes it makes. The inspector's States section is removed.

Loading defaults to a loader, chosen on the element and followed by everything inside it that makes no choice of its own: a **Skeleton** of the element, or a **Loading indicator**, an icon centered in its box, a spinner unless another of seven icons is picked. Icons are names in the page document rather than drawings, so each renderer draws them its own way. The choice is a new optional field, so pages move to version 12 and a Studio rolled back to before it refuses pages that use it, as with earlier page versions. An empty list without a design shows its template row dimmed with "Nothing to show yet".

Selecting nothing selects the page, so the page's action bar appears only after the page itself is clicked; otherwise a bar would always sit beside the page.

## 2026-12-17 — Data environments are chosen from a menu in the project bar

The Live/Development switch above a collection is replaced by a menu at the start of the project bar, after the sidebar toggle. Each option shows its icon and name, when it was last published and, below, when it was last edited, so a designer can tell which data is current before choosing. For live data, the publish time is when the latest of its items still published was published, so it agrees with the items' statuses on the same screen: unpublishing that item moves it back, and with none published it reads **Nothing published yet**. A site release is not counted, since it carries pages and theme rather than data, and published sites follow live data. Migration `0026` adds `published_at` to `collection_items`, set on publish and cleared on unpublish and on development copies; items published before it take their last change as their publish time, the latest they can have been published. Development data is never published. The last edit is the latest item change or deletion in that environment, read by `collections.activity`, which needs `content` for live data and `design` for development data, like reading the items. The menu is shown only to those who design, since only they can see development data, and it stays in the project bar when the Backend has no collections yet. When the activity cannot be read, the option says so instead of loading forever.

## 2026-12-17 — Values are linked from an action bar on the selected element, and shown as chips

Step 2 of the [components plan](../plans/components.md). The inspector's Data links section, with its `{variable.column}` text field, is gone. A narrow bar to the right of the one selected element holds what the element can show from data: **Insert value** on a text, **Link image** and **Link description** on an image, and **Repeat contents for** on a container until fills replace lists. The bar is a Radix popover anchored to the element and repositioned every frame, so it follows scrolling, zooming and dragging, and it never takes focus from the canvas.

Words are typed on the canvas. A linked value sits in the text as a chip that moves and deletes whole while the text is edited. Picking from the bar ends the edit, so the editor keeps where the caret was, and the value goes there when the text has not changed since; otherwise it goes at the end. The selected text shows its values as chips. Clicking a chip opens its settings: which variable and column it shows, the display choices that fit the column's type, and removing it. Dates get formats, numbers get decimals and thousands, and words get letter case and a length; every type can say what shows when it is empty. A text that links values keeps its own words for Placeholders. When its last value is removed, its words become its own again.

## 2026-12-17 — Variables are named in plain words, and their query opens below the canvas

Step 1 of the [components plan](../plans/components.md). A variable's name is what people read, such as "All posts", so it may hold letters, digits, spaces, hyphens and underscores, up to 40 characters, starting with a letter. Text templates and state conditions need a name without spaces, so each variable also has a key derived from its name (`variableKey`): lowercase, with every run of other characters turned into one underscore, so "All posts" is `all_posts`. Keys, not names, must be unique in a project, which stops "All posts" and "all_posts" from both existing. Templates are written with the key and still match by variable ID, so renaming a variable keeps its links.

**Edit query** on a variable opens the same query dock the Data screen uses, below the canvas, instead of splitting the page. The dock lives in the URL (`queryDock`, `queryVariable`) like the Data screen's, and it only resizes the canvas, so the sidebars stay where they are. When the editor is narrow enough that the inspector sits below the canvas, the query and the inspector share that space as two tabs rather than stacking.

Dragging a variable onto the canvas is removed. It inserted a card that showed every column, and it was the only way to start a list from a variable. Lists are built by choosing **Repeat contents for** on a container until components and fills replace them in later steps of the plan.

## 2026-12-17 — Element states are overrides on the page, and Studio resolves them from development data

Step 6 of the [page data plan](../plans/page-data.md) ships in two pull requests. This one gives any element states; the second adds Required variables and each app's Not found and Error pages. Page documents move to version 11. An element lists its states (`states`): at most one design for each built-in state (Loading, Error, Not found, Empty) and any number of custom states with a condition. What a state changes is kept on each element it changes, keyed by state ID (`stateOverrides`), with the same fields a size class overrides. An element added while a state is being designed gets **Show in** for that state, so it appears only there. Keeping a state's changes beside the base values, as size classes do, means a state never copies the structure, and an edit to the base design reaches every state that does not override it.

States resolve in a fixed order: built-in states first, then the first custom state whose condition holds, otherwise Ready. Overrides apply after size classes, outer element first, so a card's state can restyle its contents and a title's own state still wins. An undesigned Error, and an undesigned Not found for a required variable, go to the nearest enclosing element with that design, as an error boundary does, and otherwise to the page's fallback. An undesigned Loading draws a skeleton and an undesigned Empty dims the list's template row. Conditions are a small expression tree in the kernel, evaluated with SQL's NULL logic, and written in SQL through the `queries` parser or as visual rows. The server checks that every column a condition names belongs to a variable the page can use, as it checks links. Text and other content stay shared between states; only geometry, layout, appearance and visibility are overridden.

Studio resolves states from the canvas's development data, per list row, so each row shows its own state. The state switcher in the editor bar picks Automatic or one element's state, and the choice lives in the URL (`stateOwner`, `state`) like the size class does. Edits made while a state is chosen go to its overrides, and Ready edits the base design.

## 2026-12-17 — Collection filters run on the server and live in the URL

A collection's table filters on the server, as it already searches, sorts and pages, because filtering one loaded page of up to 1,000 items would mislead. The filters are a list of `{ field, operator, value }` conditions (the kernel's `itemFilter`), all of which must match, kept in the URL as `filters` so a filtered view survives a reload and can be shared. Each field type takes its own comparisons (`itemFilterOperators`), and the server reads values the way search and sort do, so a value left over from a type change reads as empty. A value is always written as text and turned into a number or yes-or-no on the server. A condition on a field that is gone, or one still missing its value, is skipped rather than refused. Without that, a link from before a field was removed, or the moment between choosing a comparison and typing its value, would fail the whole request.

Conditions are combined with AND only. Any-of groups would need a nested editor, and the docked query designer already covers those cases. **Clear query** in the dock empties the query rather than resetting it to the open collection, so the flow starts again from its source step. On a variable's query it empties the draft, which **Discard** still undoes.

Studio shows nothing of what a role cannot use, not even a note that it exists. The query dock renders only for owners and designers, whatever the URL asks, and an app's or page's address sends anyone else back to the project instead of saying the editor is for designers. The server's checks are unchanged.

## 2026-12-16 — Password reset uses Better Auth's one-time links, and local development runs at named portless addresses

Password reset uses Better Auth's own reset tokens rather than a table of ours: each works once and expires after an hour. Using one revokes every session for the account, because someone resetting a password may be shutting out whoever else has it. The request answers the same for every address, and the email leaves after the response through the Worker's `waitUntil`, since sending only for real accounts would otherwise make those answers slower. The emailed link opens Studio's reset page directly, with the token in the URL fragment, instead of Better Auth's link route, which checks the token and then redirects with it in a query string. A fragment never reaches a server or a referrer, so the token cannot leak through the page's own asset requests or logs; Better Auth's route is closed. The cost is that an expired or used link is only reported when the new password is sent. Studio moves the token from the address bar into session storage as the reset page loads, so it does not stay in history either. Better Auth revokes sessions before it changes the password, and D1 has no transaction around the two, so a sign-in running at the same moment could keep a session. Sessions are revoked again after the change, and for a minute after a password changes each new sign-in session is checked against the current password, which closes that gap without slowing other sign-ins. A reset is logged as the `auth.password_reset` diagnostic rather than an audit event, because audit events belong to a workspace and a reset happens before anyone is signed in.

Local development runs Studio and Website through portless at `https://studio.texivora.localhost` and `https://texivora.localhost`, so a password manager saves one stable sign-in per app instead of one per port. Studio's Vite config passes portless's `PORTLESS_URL` to the Worker as `BETTER_AUTH_URL`, which keeps sign-in's origin check strict at whichever address it runs. A `.localhost` name counts as local, like loopback, because it only ever reaches this machine; `wrangler.jsonc` keeps `http://localhost:3000` for running without portless. Published sites stay at `<slug>.localhost:3002`, since a name for every site would need portless's wildcard routing for the whole proxy.

## 2026-12-16 — Queries are parsed into our own tree, and the visual builder is a fixed flow over it

Step 4 of the [page data plan](../plans/page-data.md) compared `node-sql-parser` with sqlparser-rs built to WebAssembly and chose `node-sql-parser`. It is plain JavaScript, so Studio checks SQL as it is typed without loading a WebAssembly module, and the same code runs in the Worker. Its tree is not used beyond parsing. The parser reads some SQL differently from SQLite: it gives `AND` and `OR` the same precedence, reads `"x"` as a name, cannot read `CROSS JOIN`, reserves names such as `count`, and does not escape what it writes back. The package therefore turns its tree into our own, fixes the precedence, refuses whatever it cannot read the way SQLite would, and prints SQL with its own printer, which quotes names the parser reserves and writes cross joins as commas. Tests check that printed SQL parses back to the same tree, including randomly built queries.

The visual builder edits a `Flow` with one place for each clause, in the order SQL runs them, rather than a free graph of nodes. A free graph would need its own rules for what may follow what, and could draw queries no single `SELECT` writes. With a fixed order, any flow writes one query, and any query of that shape reads back as the same flow. Queries of another shape, such as `DISTINCT`, `IN` or a subquery, stay on the SQL tab, read-only in the chart. Joins follow reference fields only, so the builder never offers a join that matches nothing.

The chart uses React Flow laid out with dagre, a small synchronous layout that is enough for a chain of eight steps; ELK would add a worker and an asynchronous layout for no gain. The SQL tab uses CodeMirror 6 through `@uiw/react-codemirror`, whose SQL language completes the collections and fields from a schema. Until step 5 saves queries in variables, the query being tried is kept in the browser's local storage, so nothing about it is stored on the server yet.

## 2026-12-16 — A development copy keeps its live item's ID, and references are checked within one environment

Items are keyed by their ID and environment (migration `0024`), so copying live data into development data keeps each item's ID. A reference field stores an item ID, and copies with new IDs would leave every copied reference pointing at live items, or at nothing. Keeping IDs means copying the collections a reference joins gives development data the same links as live data, with no remapping. The cost is that every lookup and write of one item names its environment too; the service does that through one helper (`itemMatches`), and a test checks that writing a copy never touches its live item.

A reference must point at an item of the field's collection in the same environment, checked when an item is saved and again in its write batch, so development data never points into live data or the other way. A reference field must name a collection of the same project, and a collection that another collection's fields point at cannot be deleted (`collection_in_use`, naming them). Deleting a single item is still allowed: references to it read as missing until changed, as images deleted from the library do. A value never becomes a reference, and a reference becomes nothing else, since an item ID means something only to its own collection.

## 2026-12-16 — Removed fields are kept beside a collection's fields, and type changes convert values when saved

Removed fields go in their own `retired_fields` column rather than staying in `fields` with a mark. Every reader of `fields` (forms, the table, search, sort, samples and the checks on item values) keeps seeing only the fields in use, and nothing can show a retired field by forgetting to filter it out.

A type change converts stored values in the same batch as the save, rather than each value being converted whenever it is read. Search and sort run in SQL over stored values, so values converted only on read would show in forms but sort and search as empty. Converting in the save keeps one meaning for every value. The batch holds only while every item still has the revision it was read with, so an item saved meanwhile cannot keep a value of the old type. The rules live in the kernel's `convertItemValue`, so Studio's preview and the server's save agree. A preview counts live values only, since development data is free to wipe.

Erasing a removed field's values reaches deleted items too, because it exists for data that must go. Restoring a field is listing it again in a save, so it needs no operation of its own.

## 2026-12-16 — Development and live items share one table and one set of fields, and development data needs design

Step 2 of the [page data plan](../plans/page-data.md) starts by keeping items in `collection_items` with an `environment` column rather than in a second table. The same checks, limits, revisions and audit serve both, and the queries of step 4 compile to one table with one more condition. Each environment has its own addresses, order and item limit, so copying live data never collides with samples.

Both environments share the collection's fields, as Bubble's do, instead of live data keeping its own copy that a publish brings up to date, as the plan first had it. A field change reaches live data at once. That is safe because each release pins the fields it was published with, and fields only move forward: removing one retires it and keeps its values. A second set of fields would double every check, make copying live data convert between them, and compile each query against different fields in each environment.

Reading development data needs `design`, not only writing it. It exists for designing, and it can hold copies of live drafts, which Viewers may not read. Designers already read live drafts through `content`, so **Copy live data** is theirs as well as owners', not owners' alone as the plan first said. Copying replaces the development data instead of adding to it, so repeated copies never pile up, and it runs as one `INSERT … SELECT` batch, so up to 1,000 drafts never pass through the Worker.

Samples are stored items, made in the collection's create batch, rather than values shown while development data is empty. They can be edited, deleted and queried like any item. Publishing takes live items only, so nothing designed with can reach a site.

## 2026-12-16 — Pages get data through variables, and published sites follow live data

The [page data plan](../plans/page-data.md) replaces steps 4 to 6 of the [data binding plan](../plans/data-binding.md).

A first attempt put a repeat and field bindings directly on elements. It was hard to follow and could show one collection's items in only one place. Data now reaches pages only through variables:
- A variable is shaped by a SQL query, written by hand or by a visual builder.
- Its scope is chosen from pages, apps or the whole project.
- Elements link to it with display options.

Queries are stored as checked trees naming collections and fields by ID. The server compiles them for one project and one environment and never runs query text, so another project's data cannot be named. Builders always work with development data, and the canvas can follow a query while it is edited; published sites read live data.

This reverses the earlier decision to read collections at publish time. A release now pins the pages, variables, queries and fields, not the data. Published sites follow live data as it changes, rendering each page at publish or on request as each variable needs. Saving copies of the data with every release would undo content changes on every rollback, keep deleted items alive and grow with every publish.

Fields only move forward: removing one retires it and keeps its values, so an older release can be restored. Any element can have states: built-in Loading, Error, Not found and Empty states, and custom states shown when their conditions hold. They are modelled on react-layout's render states and designed as overrides, as size classes are. Each app gets its own Not found page. Texivora mirrors react-layout's model in the kernel rather than depending on react-layout, because published pages are not React and page documents must stay platform-neutral.

## 2026-12-16 — Data is a project screen with a server-paged table and the item docked beside it

Collections get their own project screen, **Data**, beside Theme and Assets, rather than a screen inside the Backend part, because a project has at most one open Backend and its collections serve every app. The Backend in the part tree opens the same screen. Items show in a table, like a database's, rather than a list: the server searches, sorts and pages them, because a collection holds up to 1,000 items and a search or sort over one loaded page would mislead. Each collection has its own path, `/projects/$projectId/data/$collectionId`, because it is a resource; the search, sort and page are search params, like the open item and the collection dialog, so a view can be reloaded, shared and undone with Back. The item form docks beside the table instead of covering it, so the table stays in use while an item is open. Each collection is a tab resource of its own, so it can be opened in a new Studio tab; an open item is passing state inside its collection's tab, so moving between items never opens tabs. Text, numbers and dates are edited in place, since they need no picker; images, links, choices and yes-or-no values change in the form. Publishing an item from its form saves it first, because a publish that skipped unsaved edits would surprise. Column order and hidden columns are not saved yet. The server keeps reordering items, which no screen offers while the table sorts by column.

## 2026-12-16 — Collections store items as JSON with drafts and a published copy

Step 2 of the [data binding plan](../plans/data-binding.md) adds collections and items to the backend, without Studio screens yet. An item's values are one JSON object keyed by field ID, checked against the collection's fields by the kernel, instead of a column per field, so changing fields never needs a schema change; values of a removed field stay stored until the item is next saved and read as empty meanwhile. Each item keeps its draft and a published copy side by side rather than a row per revision, because only the published copy can reach a site and the plan leaves item history to audit. Publishing keeps the revision, so comparing it with the published revision says whether an item has unpublished changes. Item writes check in the same batch that the collection's fields are still those the values were checked against, so a field change and an item save cannot pass each other. Links reuse the page action shape, so a link field can drive an element's click action without conversion. Deleting an image an item uses is not refused yet; publishing data, which reads items, handles that in step 5.

## 2026-12-16 — Project grants have roles

A project grant is now a Designer, Editor or Viewer instead of always a client, as the first step of the [data binding plan](../plans/data-binding.md). Designers edit pages, the theme and assets and publish; Editors will edit collection items once they exist; Viewers read, as clients did, and every existing grant reads as a Viewer so nobody gained access. The migration leaves those grants stored as `client` and keeps `client` allowed, because deploys apply migrations before the new Worker ships and a rollback runs the old Worker on the new schema; rewriting the rows at once would have locked shared people out during either window. A later migration converts them once this release is live. Sharing, roles and project settings stay with the workspace owner, so a grant can never be used to widen itself. Moving a published site to a new address is also the owner's, since it breaks links. Someone who already has access is not invited again, and a new invitation to the same address replaces older open ones, so an accepted invitation always grants the role it shows. Roles map to permissions in the kernel, and the services check the permission inside each write batch as they checked ownership before, so the security model is unchanged apart from who passes the check. See [project roles](security.md#project-roles).

## 2026-12-16 — Data binding reads collections at publish time

The first data binding slice resolves bindings when a site is published, not while it is viewed, following the [data binding plan](../plans/data-binding.md). Published sites stay static and script-free under their content security policy, with no public data API and no end-user identity to protect. A site shows its items as of its latest release, and auto publish keeps that current. Collections and items are rows scoped by project in the shared D1 database, with each item's values in one JSON document validated against its collection's typed fields, because a table or database per customer collection would need runtime schema changes. Writes from published sites, such as forms, need a runtime and a change to that security model, so they get their own plan. Who edits what is set by project roles that the plan adds first: Owner, Designer (pages, fields and publishing, but not sharing), Editor (items only) and Viewer (published items, as today's client grants), checked on the server.

## 2026-12-16 — Production publishing is on

Studio's production configuration has the `SITES` bucket binding and `SITES_URL` again, so owners can publish sites to `*.texivora.app`. The operator steps were done in their documented order, with authorization: the wildcard DNS record and Always Use HTTPS on the `texivora.app` zone, the private `texivora-sites` bucket, the production migrations, and the sites Worker, which was checked to return the platform 404 for an unused address before Studio was connected. The sites Worker is still deployed by hand rather than by CI, so a change to it needs an authorized deploy. Alpha stays without publishing.

## 2026-12-15 — Release previews read the release's own image copies

Studio's release preview loads images from the copies a release made when it was published, through a private, uncached route that checks the viewer can read the project, instead of from the asset library. A release never depends on the library, so its preview should not either: an image deleted from the library after publishing still shows in the release and in its preview. The route accepts only an asset file name and reads only the release's `_site/images` folder.

## 2026-12-15 — Where links open is a setting with three levels

A plain click on a Studio link opens in the current tab or a new one, as the **Open links in** setting says. It follows the canvas view's levels: each person chooses a default in Appearance, and a workspace or project owner can choose for everyone, with null meaning the level above, because a team that works across many pages may want tabs while another wants one. Ctrl, Cmd and middle clicks always open a new tab, as browsers do, whatever the setting says, and a resource another tab shows always goes to that tab. The tab is chosen where navigation lands rather than on click, so every link, menu item and navigation from code follows it without changing how clicks reach links and menus; only a navigation that adds a history entry opens a tab, so a redirect after it stays in that tab and Back and Forward keep returning to the tab that showed each entry. The destination decides which levels apply, since that is the project the link leads into.

## 2026-12-15 — A resource opens in one tab

Opening a resource in a new tab selects the tab that already shows it instead of adding a second one, whether by Ctrl-click, Cmd-click, middle-click, an **Open in new tab** menu item, the command picker or a newly created project. Tabs on one resource shared its drafts anyway, so a second tab only doubled the tab bar and made its names carry the project to tell them apart. The existing tab keeps what it showed, such as an open preview, unless the link asks for more than the resource, such as a panel, which it then shows. Plain navigation follows the same rule: a link to a resource another tab shows selects that tab and shows the link there, while the tab it was followed from keeps its own page and drafts, so it does not ask about them. Tabs are matched by the same resource key that names and labels them.

## 2026-12-15 — The asset library speaks only when something fails

Uploading or deleting an image shows a toast only when it fails, because a success is already visible: added images appear in the grid and deleted ones leave it. Files upload side by side, and each shows as a tile at once with its own preview over a skeleton until the server has stored it; the tiles come from the running uploads' mutation state, so any part of Studio that uploads shows them. Deleting asks for a second click on the card itself instead of a dialog, which keeps the grid in view, and a refusal such as an image still on a page is the toast. Clicking an image previews it at full size. The preview is the `preview` search param holding the image's ID, so it can be linked, reloaded and closed with Back; an ID the library lacks shows an Image not found dialog instead of nothing. It is a responsive dialog, a drawer on small screens, with Previous and Next buttons and the arrow keys stepping through the grid's order; the keys listen on the window because a step button loses focus when it turns off at either end. Its footer offers Download and, for owners, the same confirm-on-click Delete, after which the next image takes its place. Right-clicking a card offers Preview, Download and, for owners, Delete. An image some saved page shows wears a link badge; hovering it lists those pages, each linking to its editor, and the preview lists them as well. The library's list carries each image's pages, read from the same saved revisions that refuse deleting an image in use, and it is read again whenever the library opens, because any page edit can change it.

## 2026-12-15 — The router loads the settings overlay

Settings stay an overlay over the page they were opened from, using TanStack Router's route masking, because the router matches one page at a time and has no background location. What the overlay shows is now loaded by the router instead of looked up in components: the Studio layout route's loader depends on the `settings` search param, checks that the workspace or project it names exists and belongs to one of your workspaces, and the overlay shows one unavailable message when it does not. Sections read the loaded resource through hooks that return it defined, so no component takes it as a prop or handles a missing one; a resource deleted while its settings are open throws not found, which the overlay catches as the same unavailable message. Each settings section is split into its list and its detail instead of branching inside one component. The per-section settings route files were removed, because the parent settings route always redirects into the overlay and they never rendered. The copies of that redirect under projects, workspaces and pages, for older links that appended settings to a page's URL, were replaced by one router input rewrite to `/settings/...`, so a single `settings/$` route handles every settings URL.

## 2026-12-15 — Project screens share one React Layout surface

A project's content screens (assets, the theme and releases) share a React Layout surface hosted by the projects resource: a toolbar with the screen's title and actions above its content. Loading and error are render states of that surface, written once, so every screen keeps its toolbar while it loads or fails and only the content changes. The router chooses the state: each route spreads the surface's resource config, so its loader's pending and failure show the screen's Loading and Error states and its component only renders loaded data, read with suspense queries. A screen's empty state is a shared reusable inside the content, because an empty library must stay a drop target. Each screen's page is its surface's default state in a lazily loaded module, as the workspaces pages are, which keeps it out of the main bundle. A releases pane shown beside the focused screen in split view is not a route, so a shared pane boundary gives it the same loading and error content without the toolbar. The theme's Save button sits in the toolbar and submits the form by its ID, and the toolbar and tokens share one form through context, keyed by the saved revision. The projects list and the workspaces list follow the same rule on the studio surface: their pages are default states that render only loaded data, and the empty message is an early return inside the content rather than a ternary.

## 2026-12-14 — Images on pages

Images are their own element type, not a fill on rectangles, because an image needs alt text and should publish as an `<img>` that screen readers and search engines understand. An image element refers to an asset in the project's library by ID, never to a URL, so pages cannot load images from elsewhere and the published site's content security policy stays `img-src 'self'`. Each release copies the images its pages show, so deleting an image from the library or losing the library never breaks a published site. Deleting an image a saved page still shows is refused, like deleting a theme token in use, and publishing a page whose image is gone fails and names the page instead of leaving a hole. Size classes can resize and move an image but not swap it, because the image is what the element is. An image too wide for a narrower class fills the width and keeps its proportions. Images can be placed from the toolbar, by dropping files from the computer or by dragging them from the library, because dragging is how people expect to add pictures to a canvas. A new image takes its alt text from its file name until the owner writes a better description.

## 2026-12-14 — Project asset library

Each project gets one image library that every app in it shares, because the apps of a project share a theme and a security boundary, and an image used on the web and on a phone should be uploaded once. Owners upload PNG, JPEG, WebP or GIF up to 10 MB, read by its bytes rather than its name or type; SVG stays out, because it can run scripts. GIF is accepted here but still not for workspace images or icons. The server reads each image's width and height from its header with `image-size`, turning JPEGs by their orientation as browsers do, and refuses files it cannot read. A project holds at most 500 images. Deleting an image keeps its record for audit and removes its bytes, because published sites will carry their own copies, so a release never depends on the library. Images are served uncached, like other private images, so revoking access or signing out takes effect on the next read. Placing images on pages and publishing them is the next step.

## 2026-12-14 — Copied apps look the same and start from their own size

A new app can start as a copy of an existing app. Each copied page takes how it looked in the new app's base class as its own values, adaptation included, and keeps how it looked in every other class as overrides, so a web app copied into a mobile app is edited from its phone layout without looking different anywhere. Elements keep their IDs, because they only need to be unique within a page; links between copied pages point at the copies, and links to pages outside the app are removed. Anything an override cannot express is reported after the copy rather than blocking it. Theme tokens keep their references, so the copy follows later theme changes; because the theme has one value per token, an element whose text style or spacing tokens the new app draws at another size (a desktop page's phone layout shrinks them, a phone app's does not) cannot keep its exact size and is reported instead. A cleared fill or border color on a combined shape becomes the shape's own default paint rather than transparent, and a copy that would outgrow the page size limit creates nothing.

## 2026-12-14 — Phone designs keep a content column on wider screens

Mobile and extension pages adapt as they get wider by keeping their content in a centered 640 pixel column, with the page's fill spanning the screen, rather than by scaling or reflowing the phone design. The column is a page setting, **Content width**, stored in the page's layout so it can differ per size class and desktop pages can use it too. Because an override cannot remove a value, 0 means full width. This makes page documents version 8 and the renderer version 11.

## 2026-12-14 — Theme tokens adapt with the page

On tablets and phones, an adapting page's spacing tokens and text styles shrink by the same scales and minimums as typed gaps, padding and font sizes, so the starter theme's Heading 1 is 34 pixels on phones. The scaling applies to the theme's values, not to elements: elements keep their token references and stay bound to the style. The theme has no per-class values to edit yet. Renderer version 10 publishes the scaled values; existing releases keep what they published. A spread row that becomes a column on phones keeps at least a 24 pixel gap when its gap is a token too: where the phone would draw the token narrower, that row uses 24 pixels, so adapting a page now takes the project's theme. In Studio each page adapts the project's theme once, by its own setting, so a companion board drawn inside another page's editor shows its own sizes.

## 2026-12-14 — Responsiveness comes from layouts

Adaptive layouts lead with stacks rather than guessing from free placement. A row that spreads its children apart, or centers them, says how they relate, so on phones it becomes a column with the same alignment and a gap, and on tablets it wraps. Free containers are not turned into stacks in reading order, as the plan first proposed: their children follow their inferred pins and fit the screen. Every page adapts unless its **Adapt automatically** switch is off, which makes page documents version 7. Renderer version 9 gives adapting pages per-class rules and the device's width. Existing releases keep what they published.

## 2026-12-14 — Adaptive layouts

The ten decisions in the [adaptive layouts plan](../plans/adaptive-layouts.md) are confirmed. When a page gets narrower than its base class, it adapts on its own, and the owner's size-class overrides apply on top. Free containers stack in reading order on phones, with overlays kept in place. Horizontal stacks wrap on tablets and stack on phones. Fixed widths that don't fit become fill widths with the old width as a maximum. Large type, gaps and padding scale down. Studio infers pins from where an element is placed, so centered elements stay centered. Adaptation is computed from the base values and never stored. Every page adapts, including existing ones on their next publish, unless the page turns **Adapt automatically** off; that switch makes page documents version 7. No storage or runtime change is made by this entry.

## 2026-12-14 — Editing size classes writes overrides from the resolved page

Studio edits another size class by giving every editor, the canvas, inspector, layers and companion boards, the page as that class resolves, and writing each change back with `editInSizeClass`. The existing editing code therefore needed no per-feature override logic. A changed field goes into the class's override, or leaves it once it matches the class the override cascades from, and fields left alone keep their overrides. An override cannot remove a value, so a cleared fill or border is written as `transparent` or 0. Clearing a field that has no such value, such as a font size, is refused with a message rather than changing the base. Moving an element to a new parent places it anew in every class, because its parent is shared. Deleting in another class asks first and offers to hide the element there. No storage or runtime change is made by this entry: overrides are part of the version 6 page document.

## 2026-12-14 — Browser tests run on two workers

Browser tests ran on one Playwright worker, about 6.5 minutes for the CI set. Two workers sharing one set of local servers collided: test accounts are written to the database by a separate process, and a write from the other worker's server could fail on the lock. Each worker now gets its own Studio, website and sites servers and database (ports `3100 + 10n` to `3102 + 10n`), prepared by `scripts/browser.mjs`, which migrates one database and copies it for the others. A worker's tests still run one at a time against its own servers, so rate-limit and auth tests behave as they did. The CI set takes about 3.7 minutes. `BROWSER_WORKERS` sets the count (default 2, at most 8); more gain little because the servers share the CPU. The apps are built with the first worker's addresses, so tests of links between Studio and the website use the first worker's servers.

## 2026-12-14 — Size-class overrides

The nine decisions in the [size-class overrides plan](../plans/size-class-overrides.md) are confirmed. An element keeps base values and can override them for the other size classes. The base class follows the app's kind: web apps are desktop-first and mobile apps and extensions phone-first, and overrides cascade away from the base, as desktop-first CSS does. Overrides change sizing, position, layout, appearance, rotation and visibility, never an element's type, parent, order, text or action, so every class shows the same content in the same order. They merge field by field, can refer to theme tokens, and make page documents version 6 so a code rollback rejects them. Elements gain `hidden`. Published pages keep scaling on phones until they adapt, so live sites don't change. Adding or deleting an element affects every class, and deleting offers to hide the element in the current class instead. No storage or runtime change is made by this entry.

## 2026-12-14 — Browser tests run on Blacksmith

December's Actions usage passed the Team plan's 3,000 included minutes in two weeks, and the $5 Actions budget was nearly spent. Browser tests are about half of CI's minutes, so the `Browser tests` job runs on a Blacksmith runner (`blacksmith-2vcpu-ubuntu-2604`, matching the hosted Ubuntu 26.04 image) and uses Blacksmith's 3,000 free minutes a month per organization. Checks, deploys and Pullfrog stay on GitHub-hosted runners within the included minutes. Blacksmith's GitHub App must be installed on the repository first, or the job waits for a runner that never comes. Blacksmith runs the job on its machines, so it sees the checked-out code and the job's environment, as GitHub's runners do; the job uses no deploy credentials. Reverting is changing `runs-on` back to `ubuntu-latest`.

## 2026-12-14 — Project theme and design tokens

The ten decisions in the [theme and tokens plan](../plans/theme-and-tokens.md) are confirmed. Each project has one theme of colors (light and dark values), spacing, radii and text styles. Elements refer to tokens by stable ID, so renaming a token never rewrites pages, and token references make page documents version 5 so a code rollback can still read them. A text element uses a text style or its own typography, and editing a field detaches the style. Deleting a token that pages use is refused rather than detaching it on other people's pages. The theme has a draft and an explicit Save, and a saved theme counts as a change to publish. Published sites default to the light scheme, with dark and the visitor's setting as options. Every project starts with a starter theme while existing pages keep their raw values, and a Randomize action rerolls the starter tokens' values, keeping their IDs so bound elements follow. The curated, bundleable font list is a separate step. No storage or runtime change is made by this entry.

## 2026-12-13 — Project split view

The first part of slice 2 of the [Studio tabs and split view plan](../plans/studio-tabs-and-split-view.md) is implemented: split view moved from the page editor to the project. A split holds pages, Releases lists and releases from any app of the tab's project, laid out by a template, and the URL names it, with the path as the focused pane and `layout`, `slot` and `panes` search values for the rest. Only the focused pane is the route; other panes are views of their resource, and one click focuses them. Page panes edit the page's draft directly instead of through a form of their own, so a page shown twice stays in step. Open in split view replaces the pane that is not focused. Every canvas in a project now shares one React DnD context from the project route, because a page pane outside the editor needs one and two HTML5 backends cannot run at once. Switching Studio tabs restores the tab's whole location rather than letting the project route keep its split on the way in. Older `canvas=split` links are converted. The 3.5 second layout picker on sidebar rows and dragging rows into the split come in the second part.

## 2026-12-13 — Tabs per resource

Slice 1 of the [Studio tabs and split view plan](../plans/studio-tabs-and-split-view.md) is implemented. A tab is an ID and a link to one resource, so several tabs can show one project, and Ctrl-click, middle-click, row menus and the new tab button open resources in new tabs. Drafts stay keyed per page and a project's session is forgotten only when its last tab closes; this keeps decision 8's guarantee without tracking every page a tab visited. Tabs persist in session storage. A new project opens in its own tab rather than replacing the current one. The out-of-date toast became a side rail icon with a changelog hover card, and Back to website moved into the account menu. Studio release notes for users are generated when the release pull request is prepared, by OpenRouter's free model router unless the `OPENROUTER_MODEL` variable names another model, because free models change often. A failed generation is reported as a workflow warning rather than in the release pull request, since that pull request is created and merged by the release job.

## 2026-12-13 — Auto-layout editing

Slice 2 of the [platform-neutral documents plan](../plans/platform-neutral-documents.md) is implemented, as the [auto-layout editing plan](../plans/auto-layout-editing.md) describes. Dropping an element on a stack inserts it into the stack's flow at a line that shows where it goes, instead of turning the stack into a free container; dropping on a stack's background appends it, and dropping near a child's edge hands the drop to the parent. Moving an element into a free container fixes only Fill sizes and keeps Hug. The inspector's Layout section edits direction, a Figma-style alignment grid that reads the same in either direction, space between, stretch, gap, wrapping for horizontal stacks and padding per side; free containers show only their direction, since padding does nothing there. Absolute position takes a stack's child out of its flow so it can be pinned. Switching a free container to a stack orders its children as they sit on the page, elements drawn in a stack are inserted where they are drawn and sized to fit across it, the arrow keys along a stack move the selected element one place, and hovering a selected stack shades its padding and gaps. New pages, including a new project's Home, start as a vertical stack that stretches its children: the kernel's `createPageDocument` changed, and migration `0016` recreates the starter page trigger to match. Existing pages keep their layout. Dragging padding and gaps on the canvas is left for later.

## 2026-12-13 — Studio tabs and split view

Owners want several things open at once, including a Web app page beside its Mobile app page. The [Studio tabs and split view plan](../plans/studio-tabs-and-split-view.md) separates two ideas. Tabs become one per resource instead of one per project: a page, a releases list or a release can each open in a new tab, several tabs may show one project, and closing a tab keeps a page's draft while another tab still shows it. Split view lives inside a tab and holds resources of that tab's project only, from any of its apps, because each project has its own sidebar and a cross-project split would leave the sidebar, header and Publish with no single project to act on. Splits use layout templates built for more than two panes, with two-pane layouts first; resources reach a zone from a layout picker that opens after resting on a sidebar row for 3.5 seconds, from Open in split view, which replaces the inactive pane, or by dragging a sidebar row onto a pane, its edge or a template. Only the focused pane is a route and is edited; other panes render views of their resource. The same plan moves the out of date toast into a side rail download icon whose hover card shows release notes, which a cheap OpenRouter model writes for users from the changelog when the release pull request is made, and moves Back to website into the account menu. Format slice 2 comes next; tabs slice 1 can run alongside it, and split view waits until format slice 2 has merged.

## 2026-12-12 — Add to project and the parts sidebar

Slice 2 of the [composable projects plan](../plans/composable-projects.md) is complete. An Add to project dialog, opened from the project sidebar or the command menu (`panel=add-part`), adds a Web app, Mobile app, Extension or, while none is open, a Backend, and lists archived parts to restore; an archived Backend is offered only as a restore, since adding one would restore it under its old name. A new app opens at its Home page. Adding a Mobile app or Extension does not yet ask where to start: it starts blank until copying an app exists (slice 3), and a Backend shows as coming soon until data binding. The project sidebar lists parts only once more than one is open, so single-part projects look unchanged; each part can be renamed or archived from there, and a project keeps at least one open part. The new `/projects/$projectId/apps/$partId` route opens an app at its first page, so links no longer assume that a Web app's Home page shares its ID; the project route and the New page command use it. The header acts on the open app: Publish shows only inside a Web app, or outside an app when the project has one, and page creation and the page list follow the open app of any kind, so a project without a Web app can still edit its pages.

## 2026-12-11 — Starting points replace project types

The first half of slice 2 of the [composable projects plan](../plans/composable-projects.md) is implemented. Creation asks for a starting point instead of a type, and `project.create` takes `start`; project types can no longer be changed, so the type menu, the type-change dialog and the project type setting are gone, along with `project.change_type`. The `project_type` column is still written, mapped from the starting point, so the starter trigger keeps creating the right parts without a migration; nothing reads it any more, and a later migration can drop it. Parts change through new operations, `part.add`, `part.archive`, `part.restore` and `part.rename`, checked against each part's own revision, so two people changing different parts do not conflict. A project keeps at least one open part and at most one open Backend, and adding a Backend restores an archived one, so its notes come back. Publishing and releases name the Web app as well as the project, which moves the releases page to `/projects/$projectId/apps/$partId/releases` and the export endpoint to `/api/projects/$projectId/apps/$partId/releases/$releaseId/export`; old releases links are not redirected, since the page was only reachable from Studio. The Add to project action, the parts tree and the archive controls follow in the second half.

## 2026-12-11 — Project parts foundation

Slice 1 of the [composable projects plan](../plans/composable-projects.md) is implemented. Migration `0015` adds `project_parts` and `part_targets`, gives every page a part and every release a target, and moves `site_slug`, `live_release_id` and `auto_publish` from `applications` to the Web app's `site` target. Production holds only stub data, so the migration copies existing rows minimally rather than carefully backfilling them, which keeps the stub sites serving; release files keep their bucket keys. Project types stay for now as starting points: a type maps to parts, and changing it adds, archives or restores parts, so Studio looks the same. Slice 2 replaces types with Add to project. The default Web app, its `site` target and Home reuse the project's ID, so old page links redirect without a lookup. Tables are not rebuilt, because `page_revisions` refuses deletes: the new columns are nullable in the schema and `BEFORE INSERT` triggers require them, and identity triggers keep parts, targets and page parts fixed. Page operations take the part, and save and delete only write a page of that part.

## 2026-12-10 — Default canvas view and session sidebar state

A page link that names no canvas view opens the project's default view, then the workspace's, then the person's own default from Appearance settings, then Page. People set their own default; workspace owners set the workspace and project defaults, and each change is audited. Migration `0013` adds a non-null `canvas_view` to `user_appearance` and nullable columns to `workspaces` and `applications`. Zod validates the value instead of a database check, so the migration only adds columns and does not rebuild a table. Whether the project sidebar shows is a per-browser-tab preference in session storage, not URL state or a server setting: it survives page and project switches and reloads in that tab until toggled, and starts open on wide screens and hidden on phones. This replaces the `projectSidebar` search parameter.

## 2026-12-10 — Page document version 4

Page documents are now stored as version 4, the first slice of the [platform-neutral documents plan](../plans/platform-neutral-documents.md): logical pixels, sizing modes, layout objects with per-side padding, absolute positions with anchors, and actions as intents. Older pages convert on read and keep their look; history is not rewritten, and a save stores version 4. Conversion is lossy only for viewport units, percentage spacing and section links to missing layers, and Studio tells the owner when that happens. Spacing is pixels only, so the gap and padding unit pickers are gone. Additive migration `0012` records each release's document version, 3 for existing releases. A code rollback must keep the version 4 reader.

## 2026-12-10 — Composable projects and page format confirmed

The six proposed decisions in the [composable projects plan](../plans/composable-projects.md) are confirmed: parts replace project types, the part names, one backend per project, pages copied rather than linked between apps, project-level authorization, and single-part projects looking as they do today. In the [platform-neutral documents plan](../plans/platform-neutral-documents.md), keeping absolute positioning, converted pages keeping their look and the curated font list are confirmed, which completes that plan's decisions. Format slice 1 can start. No storage or runtime change is made by this entry.

## 2026-12-10 — Published sites operations and isolation

Static site publishing (plan steps 1 to 6) is implemented and documented. Production publishing stays off until an operator, with authorization, adds the `texivora.app` zone, creates the `texivora-sites` bucket, adds Studio's production `SITES` binding and `SITES_URL` together, and deploys the sites Worker. Studio's production `SITES_URL` was removed for now, because it was set without the bucket binding, so the dialog offered publishing that would always fail. CI keeps deploying only Studio and the website; the sites Worker is deployed by hand. Release files are retained after unpublishing and republishing, with no cleanup job yet. The isolation rules (separate domain, no cookies, one release per host, script-free output and its content security policy) and owner-only private export are recorded in [security](security.md#published-sites), and the operator steps in [operations](operations.md#published-sites).

## 2026-12-09 — Auto publish on save

Owners asked for saved pages to reach the live site without a separate step. A project can now publish automatically: while its site is live and auto publish is on, each page save publishes the saved pages again in the same request, after the save commits. Saving and publishing need the same owner permission, so the server can do this for every editor and a closed tab cannot skip it. A failed publish never fails the save; Studio shows the reason and the site keeps its previous release. Unpublishing turns auto publish off, so a later save cannot bring a site back. The first save of a never-published project opens Publish, with auto publish switched on; Studio offers this once per project in each browser. Additive migration `0011` adds `applications.auto_publish`, off for existing projects. Enabling and disabling it is audited.

## 2026-12-08 — Persisted application editor foundation

The editor uses a single header with project actions in an overflow menu, canvas-relative floating bottom tools, and a compact docked inspector with visual choices. A collapsed inspector becomes a floating rail and quick-properties card. Docked and floating properties update one draft; URL state controls the inspector presentation and preserves browser history. Pixel-labeled spacing choices preserve the existing version-1 document values, so no document or storage migration is required.

Page composition is platform-owned draft configuration, with a bounded kernel schema and private owner-authorized operations shared by Studio server functions. Additive migration `0007` backfills a starter Home page and creates future defaults atomically with project insertion, including compatibility creation paths. Application and Static site enable the editor; other profiles retain pages with access paused. Existing application identities, grants, Notes data and settings paths remain intact. Client grants do not implicitly expose owner draft documents.

Page metadata points at an immutable document/name revision. Saves require the expected revision and atomically recheck scope/profile, advance metadata, append a snapshot and audit the operation. This establishes save concurrency and retained revisions, without claiming a published release, undo/history UI or data migration rollback. Element selection and editor panels use validated URL state; unsaved forms stay local, survive settings overlays and require a discard decision before navigation away. The initial native elements are containers, text and labeled buttons. Plugin contributions, action bindings, customer routing and publishing remain later slices. No SDK API or production resources change in this slice.

Oversized inbound image requests return the existing 413 rejection without explicitly cancelling the HTTP request stream, which can otherwise reset the local Worker proxy before the response reaches its client. Unknown-length uploads still use bounded reads and release the reader; oversized remote downloads retain cancellation. The size limit, signature validation, ownership and audit contracts are unchanged.

## 2026-12-09 — Run browser tests once per change

Actions usage reached most of the monthly budget in under two days. From Dec 7 to 9, Pullfrog reviews took 37% of billed minutes, browser tests 32%, checks 13%, and jobs rounded up to a minute 11%. Browser tests also ran on every stacked layer and again on `main` after each merge.

- Pullfrog keeps its automatic first review; re-reviews on new commits are off and can be requested with `@pullfrog`.
- CI excludes 25 `@polish` browser tests that cover interface details. The 22 that remain cover access, auth, saves and conflicts, drafts, uploads, publishing, account isolation and the website boundary. The full suite still runs locally.
- Stacked PRs run browser tests once they target `main`.
- A merge to `main` reuses its PR's browser run only for the exact tested tree on top of a validated `main`, confirmed through the check run.
- The `CI passed` job reports CI failures itself.

Risk: a polish regression can reach `main` when nobody runs the full suite locally. That is acceptable for interface details; anything that protects data or access stays in CI.

## 2026-12-07 — Reduce private-repository Actions usage

CI consolidates formatting, release-policy validation and affected-package checks into one runner setup. All affected browser projects share one runner and service setup, with two Playwright workers rather than separate Studio shards and a Website runner. Identical package build/typecheck commands run once; distinct app builds and unit/integration/browser coverage remain required.

A successful main run records `validated/main` independently from the existing deployment markers. Strictly version-only manifest changes, changelogs and consumed changesets can reuse a matching validated runtime; a branch name alone grants no exemption. Changed dependencies, scripts, source, workflow or lockfile contents, and unknown validation baselines retain heavy validation. Deployment retries still compare against `deployed/<app>`, and deployment smoke tests, automatic release PRs and exact-head release merges remain unchanged. This changes CI behavior without publishing packages, changing the account's spending settings or deploying production from this working session.

## 2026-12-03 — Headless plugin foundation and Notes proof

The agreed direction is headless plugin contracts plus reusable implementations, with application-owned presentation and explicit extension bindings. The SDK lives in a separate monorepo; first-party plugins remain here. Core owns onboarding and framework-independent form integration, with React, devtools and React devtools as separate package boundaries. Registry registration generates immutable plugin identity outside authored definitions; display names are non-unique. Dynamic onboarding, optional collaboration, logging plugin boundaries, release/storage constraints and unresolved execution/lifecycle choices are recorded in the [plugin foundation design](plugin-design.md).

Start with the bounded Notes proof and required infrastructure rather than completing audit/log viewers first. This entry records the initial planning decision. The released SDK and implemented Notes backend now establish dedicated D1 storage, bundled execution and owner-write/client-read authorization, as recorded in the 2026-12-04 decision below and the [implementation plan](../plans/notes-runtime.md). Registry publication, independent executable deployment and Studio rendering remain later work.

## 2026-12-03 — Stage 1 closeout evidence and operational limits

The user confirmed working application invitations and authorized recovery/retention checks, a bounded D1/auth check and status-document reconciliation. Production and alpha R2 lifecycle inspection found only seven-day incomplete-multipart abort rules; no stored-object expiration was configured or changed. A disposable production icon was downloaded, deleted, restored from the downloaded copy and hash-verified, then removed. Existing user objects and D1 pointers were untouched. This verifies manual restore mechanics, not automated backups. Existing workspace retention and explicit image/feedback deletion behavior remain unchanged; no new erasure policy is introduced.

A production session endpoint check made 24 anonymous reads at concurrency three: all returned 200 with private/no-store and execution correlation, observed p95 869 ms and maximum 908 ms. This is a bounded availability check, not a capacity or authenticated tenant-access test. All 44 backend unit tests and 53 integration tests passed during closeout; five production smoke checks and both HTTP-to-HTTPS redirects passed. Full browser tests and authenticated production isolation were not rerun. Automated R2 backups, recovery objectives, sustained load/cost validation, scheduled limiter retention and bounce automation remain explicit operational limits. No deployment, production migration or later-stage implementation was performed.

## Shared React Layout page contracts

The Studio definition now composes the standard header, heading, actions, overflow menu and content once. Schema-backed options provide page copy, primary actions, secondary menu items and unavailable-view links; optional includes permit runtime overrides for detail titles and authorized actions. Default-state custom props carry query status and retry callbacks, while route-owned children contain domain content. Loading, failure/retry and unavailable presentation are shared. The contract lives on the default render-state definition so its props are inferred separately from Loading/Error/NotFound states.

Standard pages use createResourceLayout directly. In the installed React Layout release, makeComposable returns the raw Layout composable with semantic members and bypasses the shared renderer; it does not customize that renderer. Reserve it for genuine structural overrides. Shared UI primitives remain composable and action slots accept React nodes, preserving route-specific markup and authorization. This refactor retains the full-width top-aligned layout, visible primary buttons, separate secondary menus, URL panels and persistent shell, with no schema or migration changes.

## Texivora repository and package identity

The root project is texivora, internal packages use @texivora/studio, @texivora/database, @texivora/kernel and @texivora/ui, and the Worker configuration names texivora-studio. Imports, lint boundaries, shadcn aliases, package filters and documentation follow this identity. These packages remain private; no npm namespace claim or publication is implied. This is a source/configuration rename with no database migration, production deployment, directory move or Docker volume rename. Existing local database and image storage remain in place.

## Development inspectors

TanStack Devtools hosts Router, Query, Form and separate React Layout inspectors for the Studio and auth definition graphs. Retain the complete definition results and derive existing shell/factory exports from them so inspection uses the same live definitions as the application. Mount the inspectors once at the root, lazily and client-only in development, with development Vite instrumentation. Production builds omit the inspector module and UI; this adds no platform capability or production observability service.

## Studio layout, workspace images and early logging

The rail's workspace switcher shows the active owned workspace's image or initial; the All workspaces view uses the Texivora mark. The secondary header contains only the active workspace name, with no duplicate avatar or Workspace label. An empty owned workspace offers an Add application CTA, replaced by a plus to the left of the Applications section label when applications exist. Creation links remain scoped to an owned workspace. A separate public-home link sits immediately above the account monogram at the bottom; the monogram opens account details and sign-out. Collapsing preserves the rail and moves applications into compact named icon links. On mobile the combined navigation remains a drawer.

Every Studio resource page uses the same React Layout content structure: a top bar flush with the top of the viewport, containing the sidebar toggle, active page title, visible primary action buttons and a right-aligned shadcn overflow menu for secondary actions. Content fills the available width below, with ordinary internal padding and no centered maximum-width page wrapper. Breadcrumbs and duplicate large page headings are removed. Page descriptions remain available to assistive technology. Central semantic Header, Actions, Menu and Content composables own presentation, while route modules supply titles, buttons, menu items and content. Resource identity and open editors remain URL-driven; this presentation change requires no database migration.

Workspace deletion is an owner-authorized soft deletion, confirmed by typing its name. It atomically marks the workspace deleted, revokes its invitations, removes application grants and inserts an audit record. All workspace/application/image access excludes deleted workspaces. Workspace locks serialize deletion with application writes, image pointer updates and invitation creation/acceptance/revocation. Database records and private image objects remain retained; deletion is not data erasure and there is no restore flow in this slice. This avoids destroying audit evidence or silently presenting retained applications as accessible. The additive deleted_at migration and explicit runtime column grant are required; no hard-delete privilege is introduced.

The Studio design uses a compact global icon rail with the Texivora mark, workspace/application sidebar and spacious content canvas adapted to the existing visual identity. The workspace dropdown uses shadcn menu primitives with actual TanStack Link items and per-workspace shadcn context menus for implemented resource actions. Context menus are a preferred interaction pattern for future resource surfaces where useful actions exist. The central React Layout definition exposes resource-aware semantic regions and shared asynchronous states; generated resource pages use its shared renderer and typed configuration rather than reproducing page templates. The reference project was inspected for its layout-definition/composable patterns; Studio retains its own router, Zod adapter, data/auth stack and inline primary route modules.

Workspace images use the Workers-native private R2 binding, simulated locally without external provisioning. PostgreSQL stores an opaque nullable image key, and only the workspace owner can read or change the image. File signatures are restricted to PNG/JPEG/WebP with a 1 MiB bounded read. Replacement/removal are audited in the metadata transaction, with best-effort object cleanup and explicit cleanup diagnostics. The workspace's first character is the display fallback. The production bucket and lifecycle policy remain deployment gates.

Structured logging is required in Stage 1, superseding any interpretation that it waits for Stage 2. A field-allowlisted JSON logger and shared request boundaries provide severity, timing, outcome, safe errors and a server execution ID shared with mutation audit and response headers. Raw provider messages, errors and request payloads are not logged. Native Workers observability is the initial collection path; production retention, access, alerting and cross-service tracing remain unvalidated. Later-stage viewers/outbox infrastructure are still deferred.

## Studio resource routes and composable presentation

The user's UI revision makes `/studio` the authenticated persistent layout for all Studio pages. Workspaces and applications have dedicated overview and resource routes, with resource IDs in the path. Search parameters describe only within-page view state such as editing and sharing. This supersedes the earlier workspace/editor/share query-based resource selection. Sidebar navigation lists the authorized applications for the route's workspace rather than global Applications/Workspaces buttons. The sidebar has no brand/logo row; workspace management remains in the workspace switcher's menu. Shared page UI exposes structural primitives instead of a fixed title/description/actions prop template. Route-owned primary pages remain inline, while reusable application cards and editor forms are genuine supporting components.

## Stage 1 runtime database privileges

Local runtime uses the non-owner `platform_app` login with no superuser, role/database creation, replication, RLS bypass or role memberships. The migration owner applies schema changes and an explicit runtime grant script through `MIGRATION_DATABASE_URL`; runtime `DATABASE_URL` is never a migration fallback. These are separate processes and credentials. Privilege setup is repeatable and grants no automatic access to new tables. Column-level UPDATE grants exclude ownership, application scope and invitation identity/expiry. Audit access is INSERT-only for runtime, and integration tests prove PostgreSQL permission denials rather than relying on UI restrictions.

Auth tables retain the CRUD permissions required by Better Auth. This is a trusted server-runtime boundary, not isolation from arbitrary customer SQL or code. Server-side authorization and scoped queries still enforce tenants; RLS with authenticated transaction-local context and invitation acceptance is the next independent slice. Local tests now run services with runtime credentials and reserve the owner connection for migration, audit inspection and failure injection. Production provisioning and Workers/Hyperdrive pooling remain unvalidated. No production changes or business-data migration are performed.

The grant design follows PostgreSQL 17's [privilege model](https://www.postgresql.org/docs/17/ddl-priv.html) and [column-level GRANT rules](https://www.postgresql.org/docs/17/sql-grant.html). This decision supersedes the earlier local superuser-backed test limitation without claiming completed RLS isolation.

## URL-driven navigation state

Route search validation always uses a separately named Zod schema passed directly to validateSearch. Search types are inferred from that schema. Optional panel/editor values use explicit fallback to undefined for unsupported inputs, preserving the existing default-view behavior without manual parsing callbacks.

TanStack Router path parameters identify Studio pages and resources; validated search parameters describe within-page state such as editors and sharing panels. Components derive visible mode from the URL and resolve IDs against authorized data; URL parameters do not establish trusted scope. Form drafts and transient request status stay local. This avoids duplicate local navigation state and makes direct links, refresh and browser history work consistently. The search-state rule also applies to future filters, sorting and pagination when introduced; none are added speculatively.

## 2026-11-30 — Public homepage and inactive production email

The public homepage lives at `/`; the authenticated management application lives at `/studio`, with workspaces at `/studio/workspaces`. Auth success and invitation acceptance enter Studio. Route modules, the persistent React Layout shell and its supporting components stay colocated under `routes/studio`. The landing page uses existing shared brand tokens and shadcn primitives and describes only implemented Stage 1 behavior.

Cloudflare Email Service's native Workers binding is the initial production delivery adapter, matching the selected runtime without adding a provider SDK or browser credentials. It is implemented against generated Workers `SendEmail` types and the current structured binding API. External delivery requires an explicit `cloudflare` mode, sender and binding; active Wrangler configuration includes none of these. No external setup or delivery is authorized by this change. Mailpit remains local-only; absent delivery configuration disables sending. Provider errors expose a safe message, and the existing invitation-revocation-on-failure behavior remains. External delivery validation and provider readiness remain Stage 1 release gates; durable delivery/outbox stays Stage 2. Email verification remains temporarily disabled.

The adapter follows the [Cloudflare Workers email API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/) and [send binding restrictions](https://developers.cloudflare.com/email-service/configuration/send-bindings/), checked on 2026-11-30. No provider account, domain or DNS changes were made.

## Texivora visual identity

The imported `brand/brand.json` and SVG assets supply the early application identity: navy `#1B2A4A`, ink `#081B2D`, paper `#F5F7FB` and orange `#FF9E48`. Shared shadcn theme tokens in `packages/ui` map these to accessible surfaces and controls, including dark-theme values. Orange is an accent rather than light text on a light surface. Auth and Studio share the supplied logo and Texivora name. The brand export specifies no typography, so the existing font stack remains until typography is selected.

## Agreed product requirements

Central workspace/application management and scoped sharing; independent application identity and headless APIs/connections; modular first-party and customer plugins; standalone SDK built early and dogfooded; early npm-like registry/store with immutable releases, changelogs and scoped installations; dynamic contributions and defaults; marketplace-configurable settings and extension settings; opt-in AI with OpenRouter and BYOK; proper logging, auditing and changesets; Support plugin with customer and management surfaces; early usable MVP; rebuild existing client sites on platform. PostgreSQL preferred over Convex for this platform. Independent brand/org preferred, not finalized.

## Proposed implementation defaults (review before committing)

Cloudflare Workers + external PostgreSQL/Hyperdrive, Drizzle, Better Auth, R2/Queues/Workflows; React/TanStack/shadcn/Tailwind; separate SDK repository; Notes reference then Support; capability engine and settings engine; lock graph with one version per package/scope initially; trusted bundled/declarative early runtime; PWA before native; release Changesets and GitHub Actions. Examples throughout are sketches, not stable APIs.

## Open decisions and spikes

| Decision                                                             | Needed before    | Validation                                                                            |
| -------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------- |
| Brand, domain, GitHub/npm namespace, trademark                       | Public identity  | Exact product/registry/domain checks and legal clearance as appropriate               |
| PostgreSQL provider, Cloudflare integration, cost                    | Production alpha | Connection pooling, transaction/RLS behavior, measured cost and latency               |
| Auth provider and grant inheritance                                  | Stage 1          | Invitation, revocation, tenant isolation tests                                        |
| Execution context, outbox and changeset semantics                    | Stage 2          | Failure/retry/concurrency tests                                                       |
| SDK schema/inference and package boundaries                          | Stage 3          | Reference plugin and contract tests                                                   |
| Dynamic executable runtime                                           | Stage 3 spike    | Independent version activation, isolation, quotas, deployment cost; no arbitrary eval |
| Dependency/peer/optional resolution and version coexistence          | Stage 3          | Conflicts, cycles, two-app version test                                               |
| Settings merge, stable IDs, resolver timing and extension precedence | Stage 3          | Overrides, reset, migration, conflict and authorization tests                         |
| Plugin-owned data and migrations                                     | Stage 3/6        | Scope-aware access, rollback limitations, dynamic model benchmark                     |
| AI provider policy and cost limits                                   | Stage 5          | BYOK security, approvals, prompt injection and budget tests                           |
| Client parity and privacy obligations                                | Migration        | Actual repo review, data inventory, vendor/legal assessment                           |
| Native distribution                                                  | Later            | Store rules, signing, remote code and economics                                       |

The original planning bundle did not validate vendor pricing, availability, trademarks or runtime capabilities. The dated records below distinguish later implementation evidence from that original proposal.

## 2026-11-30 — Stage 1 implementation decisions

The initial Stage 1 implementation plan was approved for development. The user additionally requires TanStack DB, TanStack Form, React Layout and create-error; Multi-step Form is included when a flow actually needs multiple steps. These choices do not authorize later-stage features or production deployment.

| Decision                      | Choice and rationale                                                                                                                                       | Evidence / remaining limits                                                                                                                                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace/toolchain           | Retain pnpm, Vite+, TypeScript, Biome/ESLint and the existing affected-package CI; replace the unused web starter with Studio.                             | Local package scripts exercise the actual workspace; separate Node test configuration avoids running unit tests through the Workers plugin.                                                                                                    |
| Studio                        | React 19, TanStack Start/Router/Query/DB/Form, Tailwind 4 and React Layout 4.3.0 with its Zod adapter.                                                     | Start client/server Workers builds and browser integration are exercised locally. TanStack DB is pinned to the installed `1.0.0-rc.1.6`; its Query adapter and collection lifecycle are validated by the browser journey.                      |
| Error/input contracts         | Zod input schemas and create-error 0.2.1 domain error family in kernel.                                                                                    | Boundary validation and authorization tests; transports expose safe messages and structured failure codes.                                                                                                                                     |
| Identity                      | Better Auth email/password with 12-character minimum, required verified email and disabled session cookie cache.                                           | Local registration, verification and sign-out journey; production recovery/delivery/security settings remain release gates.                                                                                                                    |
| Stage 1 roles                 | One workspace owner and explicit application-only read client grants; no implicit workspace membership.                                                    | PostgreSQL negative tests and direct server-function request denial under a client's session. Custom roles, groups and ownership transfer are deferred.                                                                                        |
| Invitation semantics          | 48-hour single-use recipient-bound hashed tokens; verified recipient required; row-locked transactional acceptance; revocation invalidates pending copies. | Expiry, wrong/unverified recipient, replay, revocation and concurrent acceptance tests against PostgreSQL.                                                                                                                                     |
| Development persistence/email | PostgreSQL 17 and Mailpit in Compose, loopback ports 55432 and 8025; reviewed Drizzle migrations run explicitly.                                           | Setup and fresh-test-database migration checks. Production database/provider and email transport are not selected.                                                                                                                             |
| Package boundaries            | Private internal `@texivora/kernel` and `@texivora/database`; Studio composes the current server services.                                                 | Lint enforces kernel/client import restrictions, and framework server-only markers protect implementation modules. No public namespace reservation is implied. Additional repository interfaces wait for a concrete reusable service boundary. |
| Mutation audit                | Audit inserts share the mutation transaction; safe operation metadata and server-generated execution IDs, plus structured failure codes.                   | Integration tests cover redaction, scope constraints and mutation rollback when audit insertion fails. Full audit views, outbox and changesets remain Stage 2.                                                                                 |
| Production isolation          | Server authorization and scoped queries are implemented; RLS and least-privilege database roles remain explicit alpha gates.                               | No claim of validated pooled RLS or production tenant isolation is made from local superuser-backed tests.                                                                                                                                     |

See [Stage 1 status](stage-one.md) for implemented behavior and remaining release gates. No public publishing, client migration or deployment has been performed.

## 2026-11-30 — Auth routes and shared UI revision

This revision supersedes the earlier verified-email requirement and deferred shared-UI package decision at the explicit request of the user. Email verification is temporarily disabled for signup, login, session access and invitation acceptance. Signup signs in immediately. Recipient email matching, hashed expiring single-use invitation tokens, scoped authorization and revocation remain enforced; existing auth verification fields are retained without falsifying their values.

Login and signup have dedicated `/login` and `/signup` routes. A separate React Layout auth definition owns their persistent shell, shared configuration and semantic Card regions; each page creates its resource-specific layout. Studio uses a separate persistent React Layout shell with shadcn Sidebar navigation.

`packages/ui` now owns shared shadcn components, hooks, utilities and theme styles, exposed through explicit package exports. Prefer these controls, fields, cards, alerts and navigation components across all application screens; retain native elements where they provide document semantics or structure without a shadcn counterpart. App-specific layout composition and feature logic stay in Studio. TanStack Form remains responsible for form state and validation; shadcn FieldError renders validation feedback.

Route-owned files are colocated with their routes rather than separated into top-level `features` and `layouts` directories. Each primary page component stays inline in its route module, alongside its route configuration and hooks. Auth and Studio definitions live in their route families as `-layout.tsx`; only actual supporting UI, such as sharing and shell components, uses the nearest owning `-components/` directory. Do not extract a primary page into a `page.tsx` behind a thin route wrapper. This clarification supersedes the initial over-split page folders and is recorded in `jf-coding-conventions`. The router's non-route prefix preserves the public URL tree. Cross-route server services and reusable `packages/ui` primitives retain their shared scope.

## 2026-12-01 — Dialogs and navigation cache

Studio uses URL-controlled shadcn dialogs for creation, settings and sharing, keeping the resource page mounted beneath them. Workspace deletion retains its confirmation AlertDialog. Loaders use the installed Query client static cache-read option, followed by separate background prefetches with 30-second freshness; static reads apply only to loaders, while observers retain normal invalidation and refetch behavior. This avoids awaiting stale-data refreshes during cached navigation. Parent session reads use a 30-second query cache, with null results removed and sign-out clearing cached data. Server-side authorization remains mandatory on every operation. No schema or migration changes are required.

Route-owned dialog components read search state, path identity and authenticated actor context themselves, resolving resource records through the existing query cache. Pages mount these components without identity or navigation callback props. Form components render fields and actions only; dialogs own the single heading and surface. Shared UI primitives remain composable and independent of routes.

## 2026-12-01 - Studio settings overlay

Workspace and application editing now share one persistent settings overlay mounted in the authenticated `/studio/settings` route. React Layout defines its shell, semantic frame, breadcrumb header and independently scrolling content. The two settings sections list owned resources and link directly to `/studio/settings/workspaces/:workspaceId` and `/studio/settings/applications/:applicationId`; the existing Edit workspace and Manage application links therefore open the selected resource directly. The settings parent route validates `settingsQuery` for list filtering with a named Zod schema; section and resource identity come from dedicated paths. Resource identity stays in path parameters, while forms, images and deletion continue using the existing scoped operations and query cache.

The layout is a persistent settings overlay: a section sidebar, top breadcrumbs, restrained resource rows and responsive full-height content. At narrow widths the section navigation becomes a compact horizontal row. Account-menu Settings provides a general entry point. Creation and sharing retain their focused dialogs; deletion retains its explicit AlertDialog confirmation. This supersedes separate editing dialogs, adds no business capabilities or dependencies, and requires no database migration. Closing settings reveals the current resource page; refresh and browser history reconstruct the overlay from the URL.

Settings page actions use a fixed bottom-right footer outside the scrolling content. Form actions remain connected to their TanStack Form subscriptions through a composable action slot and explicit HTML form associations. Workspace and application forms use their shared Zod input schemas for blur and submit validation; server boundaries still revalidate every mutation.

## 2026-12-01 - Server-filtered settings and inline application registration

Settings name searches use TanStack Pacer with a 300 ms debounce and the validated `settingsQuery` URL value. The applications list additionally validates `workspace` as a UUID search filter. Separate settings queries filter names and ownership in SQL; their cache keys remain under the existing mutation-invalidation prefixes. Literal search escapes SQL wildcard characters. Application-only grants do not authorize owner settings results. No schema or migration change is required.

Settings breadcrumbs use shared shadcn Breadcrumb primitives. Resource creation links sit beside search controls. Application registration is inline at `/studio/settings/applications/new`, using a single TanStack Form with Zod validation for workspace selection and application fields, rather than opening a dialog inside settings. Workspace selection is an unsaved form draft and is not trusted for authorization; the save operation rechecks ownership.

## 2026-12-01 — Durable auth limits and explicit session transport

Stage 1 uses Better Auth's atomic custom consume contract backed by PostgreSQL rather than request-local or process-memory counters. Migration `0005` adds HMAC-keyed fixed-window buckets, an expiry index and explicit runtime grants. Concurrent clients share a single upsert decision; storage failure rejects the request. Traffic performs bounded expired-bucket cleanup. Secret rotation resets limiter namespaces, and scheduled retention and deployed load validation remain release work.

Session policy is explicit: seven-day lifetime, daily activity refresh, one-hour freshness, no cookie session cache, host-only HTTP-only SameSite=Lax cookies and Secure cookies on HTTPS. Origin/CSRF protections stay enabled and trust only the configured canonical origin. Loopback development uses one non-spoofable local address bucket. Remote operation explicitly requires Cloudflare addressing, runtime metadata and a valid edge-provided address; arbitrary forwarding headers are discarded. Auth responses are private/no-store and rate-limit responses expose Retry-After. Email verification remains disabled. Local tests exercise concurrency, transport validation, cookie attributes, session expiry/revocation and origin denial; deployment and production migrations remain separately authorized release gates.

## 2026-12-01 — Transaction-local tenant row security

Stage 1 adds RLS to tenant tables as defense in depth alongside server authorization. Owner-only workspace rows and application grants are evaluated against authenticated, transaction-local actor identity. Management/sharing use a single actor transaction per operation; nested successful scopes restore prior context and failed scopes roll back. No actor identity is accepted from a URL or client payload. Existing session/auth and rate-limit storage stay outside tenant RLS.

Fixed-search-path, table-owner SECURITY DEFINER helpers avoid recursive policy queries without exposing workspace or invitation records. Their PUBLIC execute privileges are revoked. Invitation redemption moves to one narrow database function that derives the recipient from the stored user, validates the supplied token hash and lifecycle state, serializes with workspace deletion, and commits the grant, acceptance and audit together. Runtime loses direct update access to accepted_at. Owner/table bypass is deliberate for these helpers; production migration ownership must remain separate from runtime.

Migration `0006` is additive and preserves tenant records, but changes SQL visibility and requires the matching actor-scoped server code and refreshed runtime grants. Old application code will fail closed after migration. Coordinate the code/migration rollout; rolling code back alone is insufficient. No automatic rollback that disables RLS is provided. Local raw-SQL, connection-reuse, concurrency and lifecycle tests cover the current implementation; production pooling/provider validation remains a release gate.

## 2026-12-02 — Cloudflare-native D1 migration (validated locally)

The user selected Cloudflare-native storage, superseding the PostgreSQL/Hyperdrive target and the PostgreSQL RLS implementation above. Stage 1 will use a private D1 binding, SQLite/Drizzle schema, R2 images and Cloudflare email delivery. No remote database or deployment is authorized by this local migration. Existing PostgreSQL volumes and committed migrations remain available for recovery; they must not be applied to D1. Existing data is not automatically copied into the new local database.

D1 has no PostgreSQL roles, RLS, transaction-local actor settings or stored procedures. Server-derived actor identity, scoped reads and capability checks remain mandatory. Writes use atomic D1 batches containing a checked authorization assertion, mutation statements and audit insertion. A transient mutation-check row has a named CHECK constraint requiring authorization to evaluate true; the same batch removes it. Failed authorization, constraints or audit insertion roll the entire batch back. Invitation redemption rechecks persisted recipient identity, token hash, expiry, revocation, workspace state and single-use state inside the batch. Image-pointer updates compare the previously read key to avoid concurrent replacement cleanup races. Audit update/delete triggers enforce append-only behavior against ordinary writes; binding access remains trusted and is not row-level isolation.

Implementation order: SQLite schema and separate D1 migrations; atomic mutation services; SQLite auth adapter and durable limiter; local Wrangler/Miniflare setup and negative/concurrency tests; owner/client browser acceptance; documentation cleanup and remote release checks. Acceptance requires sibling read/write denial, deletion/redemption serialization, one concurrent invitation acceptance, audit failure rollback, durable limiter counts, session lifecycle and unchanged management UI. D1 backup/restore, production delivery, domain/cookies and remote binding validation remain open until actually exercised.

Local completion evidence: SQLite migrations apply through Wrangler; formatting/lint, typecheck, 23 unit tests, 16 Miniflare D1 integration tests, all 12 browser acceptance tests and the production build pass. No remote resource was provisioned, no production migration/deployment occurred and no PostgreSQL data was imported. Stage 1 remains open for remote release gates.

## 2026-12-02 — Cloudflare alpha environment

The user approved provisioning a first remote environment and has no domain yet, so alpha uses https://texivora-studio-alpha.joey-finkel.workers.dev with email disabled. The Wrangler `alpha` environment has its own Worker, D1 database, R2 bucket and generated auth secret; local bindings stay simulated. Signup is open to anyone with the URL.

Evidence: all 10 applicable browser tests pass against the deployed URL after adapting three local assumptions. Cloudflare's edge rejects a forged CF-Connecting-IP header (403), development tools are absent in production, and invitation acceptance used a token inserted directly in D1 because email is disabled. A failed send revoked its invitation; a wrong recipient was rejected. Audit and workspace-owner triggers reject direct writes.

Recovery: restoring D1 by bookmark removed a marker row and kept the schema. An earlier restore by timestamp, 17 seconds after the migrations, returned to before them and emptied the database, so migrations were reapplied. No real user data existed. Record a bookmark before risky work and restore by bookmark. R2 recovery, email delivery, load, limiter retention and cost remain unvalidated.

## 2026-12-02 — Website and Studio split

The user owns texivora.com and chose the [deployment boundaries](architecture.md#deployment-boundaries). This supersedes earlier entries that put the homepage at `/` and Studio at `/studio` in one app. Website is `apps/website`; Studio keeps authentication, APIs and data. They share only `packages/ui`. Website uses ordinary links and cannot read sessions; lint blocks imports of server packages.

Studio pages drop the `/studio` prefix and `/` opens applications or login. Login, signup, invitation and API paths are unchanged. Old links redirect with a temporary 307. Redirect targets are encoded per segment so they stay on the Studio origin. No database migration is needed.

The user also decided that only they and invited people may sign up at launch, and that invitations come from invitations@texivora.com. Neither is implemented yet. No production resource, domain or deployment was created by this change; the deployed alpha still runs the previous single app.

## 2026-12-02 — Production launch and pipelines

Studio is live at studio.texivora.com with its own D1 database, R2 bucket, secrets and email sender. Website is live at texivora.com; it reuses the former alpha Worker, whose bindings and secret were removed. Sign-up is invitation-only outside local development: the owner address, or a live invitation token matching the email. A signed-out visitor keeps the token through sign-up. Live checks covered denied sign-up, invited sign-up, acceptance and provider acceptance of a real invitation; test data was removed by bookmark restore. This supersedes the earlier statement that sign-up limits and email were not implemented.

CI runs only affected packages. Merging to main deploys affected apps. Open: HTTPS redirect in the Cloudflare zone, R2 recovery, load, limiter retention and cost.

## 2026-12-02 — Application icons

The user asked that applications show their site's favicon, fall back to a monogram, and let owners upload an icon or switch between the three. The choice and both stored images are separate columns, so switching loses nothing. Favicons are copied to R2 instead of linked, so viewers' browsers do not contact other sites. The additive migration gives existing applications the favicon choice; they show a monogram until an owner refreshes the site icon.

## 2026-12-02 — Invitation links

The user chose `/invitations/{token}` over a URL fragment. The value stays an unguessable token rather than the invitation ID because the database stores only its hash. Login and signup carry it in the `invitation` search parameter. Fragment links are no longer read; production had no open invitations.

## 2026-12-02 — Responsive dialogs

Studio dialogs use `ResponsiveDialog` from `packages/ui`: a dialog from 768 px and a Vaul drawer below. Forms send their actions to the fixed footer. Crossing that width while a form is open remounts it and loses unsaved text. The invitation page uses the shared site header without a card. On phones, `/settings` is a list of sections; each section has a bar with Back, its title and Close instead of the sidebar, breadcrumbs and Done button. On desktop `/settings` shows Workspaces.

## 2026-12-02 — Backend package

The user asked to move the backend out of Studio and build it with Effect so private and public APIs stay separate. It is a package, not a Worker: Studio still runs it in its own Worker, and `texivora-api` can use the public entry point later. Login, permissions, audit history and the database did not change. The database batch still checks permission, applies the change and writes the audit record together.

## 2026-12-02 — Feedback button

The user asked for the King of Vinland's Saga feedback button in Studio, visible only to the owner email, with each submission opening a GitHub issue. Everything goes into one issue by default; items can be moved to other issues or kept for later. Issues link to images that only the owner can open. The same content sent twice returns the existing issue. Feedback is not in the audit history, because audit records need a workspace; the request log and the issue itself record it. No migration is needed.

Signing out removes everything the account kept in the browser: cached data and anything in storage whose key starts with `texivora-`, including feedback that was not sent. An expired session or a different account, such as after a sign-in in another tab, reloads the page, which empties its memory. Stored data is cleared when a different account signs in, so the same person keeps unsent feedback. Query keys therefore do not hold a user ID.

During local development, every signed-in user can use feedback. Elsewhere it stays limited to the owner email.

While annotating, clicking an element opens a note, and holding Ctrl (Command on a Mac) while clicking selects several elements for one note. The toolbar also offers the entire page. Touch screens have no key to hold, so they annotate one element or the page. A note's selector field holds comma-separated selectors, so notes saved earlier still work.

Feedback attachments are deleted from R2 when their GitHub issue closes, using a signed, repository-checked Issues webhook and a server-written per-issue file manifest. Split issues retain separate files. Deletion is permanent even if reopened. Partial deletion retains the manifest for operator redelivery; no database migration is required. GitHub webhook configuration and Worker secrets remain deployment prerequisites.

## 2026-12-03 — Feedback issue auto-close on merged fix PR

Feedback issues stay open while a fix is in progress so their private images remain available. Fix PRs include `Fixes #<n>`. When that PR merges, a T3 scheduled task closes only open issues authored by `app/texivora-feedback` that the merged PR references (`Fixes`, `Closes`, `Resolves`, `Relates to`, or bare `#n`). Closing an abandoned PR does not close the issue. Closing the issue still permanently deletes its R2 images through the existing GitHub App webhook.

## 2026-12-02 — Independent automated project releases

Apps and packages use independent Changesets versions with no linked or fixed groups. Private projects are versioned and tagged without npm publishing. The existing six projects receive an initial 0.1.0 changeset; the root manifest is tooling only. PRs carry a changeset or an explicit empty changeset for non-release work. Successful main CI prepares a release PR; merging it applies generated versions/changelogs, and successful CI records immutable per-project tags. GITHUB_TOKEN-created release PRs receive an explicit workflow dispatch so they run CI without an additional secret. Existing automatic app deployments and deployed markers remain separate. No data migration or production configuration is changed by this setup.

## 2026-12-02 — Studio update notice

The user asked for a shadcn toast when an open Studio tab is out of date, only for signed-in users. Each build contains the version from `apps/studio/package.json`. Open tabs ask `/api/version` every five minutes and when the window regains focus.

The `Toaster` is in the root layout so any page can show a toast; the version check belongs to each layout. `_studio` shows a toast with a Refresh action and never refreshes by itself, so unsaved work waits for the user. `_auth` refreshes silently, once per version, only when every field is empty and unfocused. Invitation pages and the website do not check. Refreshing an idle Studio session is not implemented because Studio cannot yet tell whether every form is unchanged. A deploy that does not change the Studio version triggers nothing.

## 2026-12-03 — Automatic releases

The user asked for automatic changeset publishing and chose merging the release PR automatically with GitHub releases over releases alone or npm. A release PR merges once its CI passes, without a review; feature PRs still need a person. This replaces the earlier rule that a person merges the release PR. The private repository's plan has no branch protection or built-in auto-merge, so a CI job merges the exact commit that was tested. Because merges by GITHUB_TOKEN start no workflow, that job starts CI on main, so CI started by hand on main now also deploys. Projects stay private and nothing goes to npm.

## 2026-12-03 — Application icon picker

The user asked for one popover with Site logo, Custom and Monogram tabs, shown as a drawer on mobile, and for a monogram background color. `ResponsivePopover` follows `ResponsiveDialog`. Opening a tab only previews it; each tab has a button that applies it. The open tab is in the URL. The color is a nullable column, where null is the default, so the additive migration changes no existing icon and works with the old code. Only lowercase six-digit hex colors are accepted. Monogram text is black or white, whichever has more contrast.

## 2026-12-03 — Discord deployment notifications

Automatic deployments send one Discord success message per CI run, after all affected apps deploy, pass smoke tests and record their deployed commits. The message lists each deployed app, version and current release changelog entries, with long notes shortened and linked to the full changelog at the deployed commit. This replaces one message per app; release preparation and tagging do not announce deployment. Failure notifications remain separate. No runtime or data migration is required.

## 2026-12-03 — Account appearance

Studio defaults application icons to circles. Settings → Appearance offers visual Circular, Rounded square and Square choices for all application logos and monograms, including settings, navigation, cards and icon previews. Workspace images keep their existing shape. The choice belongs to the signed-in account and syncs through the server; open devices refresh it on window focus or page reload. It is not a workspace or application setting.

The additive 0004 migration creates account appearance and append-only appearance audit tables. A missing preference resolves to circular without creating a record. Typed private operations validate shapes, accept no account identity and derive the user from the session. Each save and its execution-correlated audit event commit atomically. Existing data is preserved, the old application can run with the added tables, and rolling back code leaves stored preferences intact. No production migration or deployment is part of this change.

## 2026-12-04 — First persisted Notes backend

The Notes contract lives in `plugins/notes` and imports the released public SDK and Zod only. The platform supplies D1 persistence through the contract's host storage interface. The first proof uses dedicated Notes and installation tables, with a composite application/installation foreign key and immutable scope identities. Installation permissions are the two read/write flags; current application grants remain the existing join table. Workspace owners can read/write, current application clients can read, and deleted workspaces or revoked clients lose access on execution.

Installations pin the single bundled Notes implementation by opaque plugin ID, exact version and normalized source fingerprint, with SDK 0.1.0 declared by that executable mapping. This is a trusted bundled source pin, not a published registry artifact or arbitrary package loader. Unknown versions, mismatched fingerprints, disabled installations and missing permission flags are denied. Display names do not identify plugins. There is no automatic upgrade or destructive uninstall.

Private install/list/create/update operations derive identity from the authenticated session and reuse the SDK capability handlers. Mutations check current authorization, installation state and expected note revision inside the D1 batch that also writes the note and audit event. Note revisions increment independently of installation configuration revisions. Lists use timestamp/ID cursor ordering. SDK 0.1.0 hides handler failure details, so stale writes fail without partial changes but do not yet return a dedicated conflict response. Migration 0005 is additive; rolling back application code leaves the new tables intact. Production migration, deployment and Studio rendering remain outside this backend change.

## 2026-12-07 — Projects and builder foundation

The user selected an app/service builder direction. Projects replace applications as the top-level product concept, with application, static-site, CMS and API/backend profiles. The existing physical `applications` table and foreign keys stay in place to preserve identity, grants, icons, invitations and Notes scope. Additive D1 migration 0006 gives old rows the application profile and configuration revision 1. No production migration or deployment is part of this change. Rollback to older code preserves the columns and data, but older runtimes do not enforce profile compatibility; do not run them against downgraded projects without a compatibility plan.

Type changes require workspace ownership and an expected configuration revision, and atomically commit the type, next revision and execution-correlated audit event. Unsupported functionality is disabled rather than deleted. The current trusted Notes host supports application/API profiles only and checks this on reads, installs and transactional writes. This is a bounded host policy pending the standalone SDK targets contract, not a general plugin compatibility resolver. Downgrading does not modify installation enable flags or note revisions.

Studio now uses project routes and a compact type-specific workspace. Old application links redirect, including the sharing panel. Settings paths, icon endpoints and existing application operations remain compatibility interfaces. The four profiles currently create shells with planned tool areas; they do not publish sites, expose APIs or implement CMS editing. Connecting an existing external site remains available in compatibility settings.

Creation uses @jfdevelops/react-multi-step-form 1.0.0 with module-level definitions and field renderers. Each router owns a separate form instance configured with `.withForm` outside React, so SSR requests and browser routers do not share mutable drafts. Router navigation resets drafts when entering or leaving creation and derives the library's type field from validated URL state; the flow needs no effects. Workspace choice and shared name/description answers survive type changes and Back within the open dialog; closing discards them. Drafts and request failures stay in memory without browser persistence. All profiles currently share their details fields, so there are no type-specific drafts yet. Subsequent editor work will add persisted page documents and a Home page; plugin installation moves into that editor afterward.

Project creation places an arrow-only Back control in the header and keeps only Cancel/Create in the final-step footer. The project toolbar displays the current type as a dropdown. Selecting a different type opens a confirmation dialog with a before/after diagram, preserved content/access and tool-area changes; persistence happens only after confirmation. Shared Studio support components are grouped by shell, navigation, pages, projects and forms. Interactive UI controls use pointer cursors.


Project mode keeps the workspace rail fixed to the viewport, removes its collapse control and keyboard toggle, and places project identity in the tools sidebar. On desktop, the project sidebar spans the full viewport beside the header and content; each content region scrolls independently. Rail navigation uses the same compact state as its sidebar provider so labels, icons and tooltips remain consistent. Manage project includes metadata, the current type and confirmed type changes, sharing, current grants and pending invitations. Settings originally used routes nested under the originating page; this is superseded by the masked Studio settings decision below. Target settings identity is validated separately from the background identity; all mutations retain their existing server-side authorization. Refresh and browser history reconstruct the overlay from its URL, and closing returns to the originating page. No database migration is needed for these refinements.


Studio owns one project creation overlay across its authenticated routes. New project links set the validated `createProject` search flag on the current path, retaining the underlying page and its view state. Creation reads the current workspace directly from workspace/project route scope. Every flow includes a second workspace-selection step with compact logo/project-count cards matching the project-type cards. Choosing a card advances directly without a redundant Continue footer. Workspace choice is a form draft; the final details header exposes both type and workspace dropdowns. New workspace in the header replaces only its dropdown with an input group and create/cancel actions; project fields remain mounted, and submission waits until that workspace edit is saved or cancelled. The dropdown and input group share fixed dimensions; validation text sits outside the control layout, and cancel precedes create and restores the dropdown without saving. Shared workspace/project name and description validators provide actionable messages without changing accepted values. Inline workspace creation expands a form card alongside the workspace choices and uses the normal authorized workspace mutation without leaving the selection screen, selects the saved workspace and advances to details. Created workspaces persist independently if the project flow is cancelled. An explicit workspace-menu action can choose another target without changing the background route or adding resource identity to search parameters. Cancellation and Back close or navigate the overlay without visiting a workspace page. Existing workspace creation deep links remain compatible. Creation drafts are reset when a new flow is explicitly started or the current flow is left.


Feedback controls mount after their browser storage initialization, avoiding interactions with streamed markup before the tools are ready. Silent version refresh checks also wait for hydration before inspecting login fields. Browser tests wait for hydrated controls before asserting that settings preserve DOM nodes, and setup navigation waits for DOM readiness plus the explicit hydration marker rather than optional development resources. Settings type confirmation uses `confirmType` independently of workspace create/delete panels, preserving confirmation across nested settings routes. No authorization or storage contract changes are involved.


The shared page-error retry action is a React component. React Layout render callbacks may run outside React component rendering, so they compose the action instead of calling router hooks directly. A failed background query after session expiry can therefore show its error state while preserving navigation to sign-in, rather than crashing the root error boundary. Retry callbacks and server-side authorization are unchanged.


Silent auth refresh is owned by each auth form rather than the parent auth route. The form passes its hydration readiness to the version check, which reruns when that readiness changes. This prevents a fast version response from permanently skipping refresh while a separately loaded login or signup form still has disabled fields. Existing checks for entered or autofilled credentials, focused fields and one refresh per version remain in place.

Workspace, project and Appearance settings use shared composable UI primitives for sections, titles, groups and rows. Controls sit beside their labels and descriptions in wide groups and stack according to group width in narrow layouts. Detail pages rely on the resource breadcrumb instead of a second large title; unavailable-resource states retain their explanatory heading. Existing form submission, access management, icon/image controls, appearance persistence and origin-preserving settings routes keep their contracts. This is a presentation change with no storage migration.

Browser acceptance runs built local Workers on dedicated ports with a new per-run configuration, secret, D1/R2 directory and local migrations. It does not attach to development servers or use their data. CI shares the validation builds with the browser job, with a build fallback for missing artifacts; production deployment rebuilds retain their normal public origins. Feature-test accounts and signed sessions are seeded only in the disposable local D1 database, using Better Auth password hashing and normal signed cookies, so setup cannot consume the real signup limit. Auth-form and limiter scenarios retain real HTTP flows. Browser scenarios execute serially without retries or relaxed permission checks. Failure artifacts include screenshots, traces, an HTML report and Worker logs. A global New project action is valid for an invited account; tests instead deny access to the inviting workspace and retain direct mutation-denial/revocation checks.

Release generation formats existing project changelogs with the repository's Biome configuration immediately after Changesets versioning, before the release action commits its output. Multi-paragraph notes can introduce whitespace-only lines even when source changesets pass formatting; generated artifacts must satisfy the same formatter without disabling Markdown checks. Commit hooks also format Markdown, covering the extra blank lines emitted by `changeset --empty`. Empty changesets remain supported for changes that do not require a project release. No version, release-note content, storage or runtime contract changes are introduced by these formatting steps.

## 2026-12-08 — Positioned shapes and canvas views

The editor now uses rectangle, circle and text tools with pointer-defined placement and dimensions. A button is a shape with optional future functionality rather than a dedicated element kind. Rectangles support free or horizontal/vertical layout; geometry, gap and padding are numeric and unit-aware instead of preset categories. React DnD handles moving/dropping with HTML5 and touch backends; pointer gestures handle drawing/resizing. The canvas directory separates the surface, elements, drag/drop, preview, handles, gesture hook and geometry. These interactions use measured canvas scaling, commit a single validated draft change and preserve the existing immutable-save and authorization boundary. Page, Overview and Split view are URL-owned presentations over the same pages; companion boards show saved documents and focus through dedicated page routes with draft protection.

Document version 2 carries bounded geometry and whitelisted units. Its 128 KiB limit leaves room for geometry when converting a valid 64 KiB version 1 document. The reader validates and converts version 1 without changing stored revisions: containers become rectangles, button labels become rectangle text, and old spacing maps to its numeric pixel value. New saves append version 2. No D1 migration or history rewrite is required. Old code cannot read version 2 documents; rollback must retain the new reader or explicitly restore compatible revisions as a separate operation. Publishing and shape actions remain unimplemented. Toolbar hotkeys use the installed TanStack adapter, including Mod+Alt+B for the inspector, and presentation reads the validated current URL immediately instead of waiting for matched-route loading to finish. Session checks are retained.

## 2026-12-08 — Studio tabs and canvas workspace

Tabs live in the authenticated Studio shell rather than in the editor. Resource identity comes from route paths, active presentation from validated search, and tab labels/picker entries from authorized cached queries. Project tabs retain the last page/view URL but exclude temporary creation and confirmation flags. The tab cache keeps unsaved page values, save baseline, expected revision and dirty selection in memory. Explicit tab/pane navigation may leave a dirty page without discarding it; normal navigation retains its discard guard. Closing a dirty project confirms discarding its cached drafts, and before-unload also protects inactive drafts. Reload/sign-out clears this session-only state; no database or local-storage persistence is introduced.

Page view centers and fits its board, and each viewport handles Ctrl/Cmd-wheel zoom independently. Split view is two equal panes with separate scroll/zoom state, automatic selection for a single companion, and preview-card choice when there are more. Focus determines which dedicated page route/form supplies editing tools while the other pane displays saved or cached draft content. The canvas project sidebar starts hidden, can be pinned through URL state, and has a rail hover/focus preview. Selection and context operations remain local validated draft changes with stable IDs, followed by the existing authorized immutable save. Shared Command primitives and TanStack-formatted keycaps standardize the new controls. Page document version 2 and D1 storage are unchanged.

## 2026-12-08 — Shared Studio header and commands

The Studio shell owns one composable header across resource and canvas routes. Routes contribute portal-based controls, preserving form identity and the existing URL-owned view state. Global search and creation share one authorized Command picker. Closing the last tab opens the Studio start route without a replacement tab; middle-click and close-all retain dirty-draft confirmation. Recent project history and Overview board positions are scoped to the mounted Studio session. Overview activation preserves stable board positions instead of moving the active page to the first slot. No browser storage, database migration or document-version change is introduced.

Save, share, settings, navigation and canvas zoom use contextual TanStack shortcuts, with a shared shortcut reference in Settings. Page creation is a project-level dialog so sidebar preview, the page selector and commands use one form. Direct resume buttons on paused pages express explicit profile-change intent and reuse the existing revision/authorization/audit operation without an additional dialog. Element drags clamp as a group to the canvas and Escape cancels them. These presentation changes do not grant draft access or bypass save revision checks.

## 2026-12-08 — Masked Studio settings

Settings use one shell-level overlay driven by validated navigation state and TanStack Router masks. Browser URLs identify settings directly under `/settings`, while in-app navigation keeps the originating route and unsaved editor mounted. Closing restores its URL and viewport state; refresh/history retain the masked route, and cold links open over the Studio start screen. Previous page-appended settings routes are redirect-only compatibility entry points. Search filters, icon tabs and project-type confirmations preserve the mask. Workspace project rows enter the existing Projects section and add a workspace return control using validated `fromWorkspace` navigation context; mismatched return context is ignored. Resource IDs remain in settings paths and all data access retains server authorization. No database or document migration is required.

## 2026-12-08 — Release automation and announcement timing

Release preparation and automatic merging explicitly use the successful CI gate with a cancellation check so intentionally skipped browser tests cannot suppress either job. The merge still matches the tested release PR head and explicitly dispatches main CI after a token-authored merge. Deployment success announcements wait for deployment and release preparation. When Changesets opens or updates a version PR, the release job resolves which apps that PR redeploys with the same affected-project rules as deployment, from the feature commit to the version branch. Those apps are announced by the merged version run with their new versions; every other deployed app is announced immediately, so an app deployed only by the feature merge is never left unannounced. If the version branch cannot be compared, nothing is deferred. Failed release preparation reports a failure and still announces the deployment. Feature merges retain deployment behavior. This changes CI orchestration only, with no runtime, storage or package compatibility migration.

## 2026-12-08 — Page document version 3 and page deletion

Page documents move to version 3 so a basic landing page can be built and saved: optional layer names, group flags, content-sized roots, a whitelisted appearance object and one click action per element. Appearance uses validated colors, bounded numbers and fixed font/alignment enums rather than free CSS. Actions are data only: a page target in the same project or an http(s), mailto, tel or same-page section URL; the save operation rejects page targets outside the project or already deleted. Older documents convert on read and roots become content-sized so long pages scroll; stored history is not rewritten. A code rollback must keep the version 3 reader.

Pages are soft-deleted through a revision-checked `page.delete` operation that keeps revisions, writes audit and never removes the last page. Migration `0008` adds the nullable `deleted_at` column; it is additive and needs no backfill.

## 2026-12-08 — Landing-page builder canvas interactions

Canvas interactions follow Figma conventions. Elements may overlap; moves snap to edges, centers and equal spacing with guides, and highlight the rectangle that will receive a drop. Ctrl/Cmd- and Shift-click toggle selection, and Shift-drag draws a marquee. Grouping wraps children in a group rectangle. A Layers hierarchy in the project sidebar selects, renames and reorders elements. Overview boards move by dragging their background or grip, using pointer listeners because the page root is also an element drag source. Overview keeps its view and drafts when pages are added, drawn on or deleted, and pans with the middle mouse button. Split panes each choose any page, including the same page twice, and can be closed. Focusing a page by its background keeps its previous selection. Canvas view switches are icon-only with tooltips, global search looks like an input with its keycap, and sidebars and the inspector animate their width; below the `lg` breakpoint the inspector stays stacked under the canvas. Board positions remain session presentation state.

## 2026-12-08 — Publish static sites before SDK targets

The builder cannot ship anything yet: page documents render only inside Studio. Publishing comes next, ahead of SDK `targets`, because it defines the build model targets need, namely what a build is, where its output lives and how a live version is pinned. A release is immutable and is rendered at publish time from saved revisions, never drafts, by a framework-free renderer shared with Studio preview. A separate sites Worker serves it. The public domain, render timing and storage layout are recorded as recommendations in the [publishing plan](../plans/static-site-publishing.md) and must be confirmed before implementation. This changes sequencing only. No runtime, storage or compatibility change has been made.

## 2026-12-09 — Platform-neutral page documents for native targets

iOS and Android apps are confirmed future build targets, alongside the web and browser extensions. Page documents therefore move to a platform-neutral version 4 after static publishing: lengths become logical pixels with fixed, fill, hug and relative sizing; auto layout is the default with absolute positioning against the parent; appearance can reference project theme tokens; size-class overrides replace CSS breakpoints; and actions become intents such as navigate, openUrl and scrollTo. Each target translates documents with its own renderer, and web CSS becomes the first output rather than the stored format. Native builds will write out Expo projects for platform toolchains rather than building apps directly. Converted version 3 pages must render unchanged, and lossy conversions are reported. The desktop-first base, size-class boundaries, project-scoped theme and font list are proposals in the [plan](../plans/platform-neutral-documents.md) awaiting confirmation. This records direction only; no format, storage or runtime change has been made.

## 2026-12-09 — Composable projects with parts

Web and mobile versions of a product often differ in navigation, screens and features, which size-class overrides cannot express by design. Projects will therefore gain parts over time instead of having one fixed type: web apps, a mobile app, an extension and one backend, with content later. App parts own their pages, navigation and base size class, and targets such as the static site, iOS and Android belong to app parts. The backend, theme, components, plugin installations and authorization stay at the project level, so every app uses the same data without a linking step. Creation asks for a starting point rather than a type, and parts are added through Add to project or offered in context. Projects with one part look as they do today. Copying a web app into a mobile app duplicates its pages, makes their compact layout the new base and keeps bindings and tokens shared. This proposes superseding the type-change design from the 2026-12-07 projects foundation decision; the naming, one-backend rule, copy semantics and type backfill are recommendations in the [plan](../plans/composable-projects.md) awaiting confirmation. This records direction only; no storage, route or runtime change has been made.

## 2026-12-09 — Builder-first delivery with hosting choices

Texivora is a builder first, in the spirit of bring-your-own-key tools: a release is build output, and its owner chooses how to deliver it. Texivora hosting and bring-your-own hosting are both supported, and custom domains will come to both. Bring-your-own starts with exporting a release and then deploys into the owner's own Cloudflare account through a connected API token. Mobile apps and extensions follow the same model: export, or delivery into the owner's App Store Connect, Google Play or Cloudflare accounts using their credentials. Over-the-air updates use the open Expo updates protocol, so the update server can belong to the owner or to Texivora. Delivery credentials are workspace secrets, encrypted at rest and only used server-side. This amends the 2026-12-08 publishing direction: `texivora.app` hosting stays, and the publishing plan gains an export step. Deploying to an owner's account and custom domains are later slices. No storage or runtime change has been made.

## 2026-12-10 — Release rollback and version addresses

Owners can make any earlier release live again. Rollback only moves the project's live pointer, because releases are immutable, and it turns auto publish off so the next save cannot silently undo it; publishing again turns it back on through the usual dialog. Every release is also served at its own address, `<slug>-v<n>.<sites domain>`, chosen over `<slug>.v<n>.<sites domain>` because a second label would fall outside the `*.texivora.app` wildcard certificate. To keep the two kinds of address apart, new site slugs cannot end in `-v<number>`; a site that already has such a slug keeps it: its own address wins over the version address it resembles, and it can still be published again. Version addresses serve only while the site is published. Studio's releases page previews a release's stored HTML in a fully sandboxed iframe rather than rendering it into Studio. No storage change is needed: the version address resolves through the existing release number column.

## 2026-12-10 — Device frames and full-width published pages

Published pages filled only a fixed 1200 pixel box, centered on a grey page. Pages are for apps, which always take the whole screen, so pages are now designed in a preset device frame (Desktop, Laptop, Tablet or Phone, like Figma's presets) with no custom sizes, and the published page fills the window. A frame is only a starting point: elements follow the window through their pins, which the inspector now exposes, and moves keep them. Phones keep laying a page out at its frame's width and scale it, because a desktop design would otherwise be cut off; size-class overrides from the platform-neutral format plan will replace that. The frame is stored in the existing root width and minimum height, so there is no format or storage change. Renderer version 3 records the new output, so releases built earlier keep their fixed width.

## 2026-12-10 — Combined shapes

Designers need shapes other than rectangles and circles, so selected shapes can be combined into one outline by union, subtract, intersect or exclude, as in Figma. A combined shape is a group rectangle with an optional `operation` rather than a new node type, so moving, the layers tree and ungrouping work unchanged, and the shapes stay editable. The field is additive to page version 4, but old runtimes parse pages strictly and reject it, so a code rollback must keep the reader. The outline is computed with Paper.js (MIT) instead of our own geometry: it does boolean operations on exact curves, so circles and rounded corners stay round, and it runs in Workers without a DOM. Clipper2 and polygon-clipping were rejected because they need curves flattened into polygons first. Published pages get the outline as an SVG path, styled through the page stylesheet so the content security policy is unchanged, and renderer version 4 records the new output.

## 2026-12-10 — Live releases without a version address, and working release previews

The live release is the site, so its address carries no version: Studio links it to the main address, and its version address redirects there with a temporary redirect, because a rollback makes it an earlier release again. Release previews in Studio now work like the published site. Serving them from the version addresses was rejected because those exist only while a site is published and the sites Worker forbids framing. Instead the preview frame keeps scripts off but shares Studio's origin, which lets Studio follow its links; without scripts, the published markup still cannot act in Studio. The text's vertical alignment is an additive optional field in page version 4, so, as with combined shapes, a code rollback must keep the reader.

## 2026-12-10 — Combined geometry scaling and mobile builder boundary

Resizing combined geometry scales the stored editable operands together with the group's box, including nested combinations, anchored offsets and size limits. Inspector edits and handle gestures use the same mutation, and the drag preview shows the scaled operands before committing one undoable change. Boolean outlines still use Paper.js. Existing saved pages keep their geometry until resized; this needs no document-version, renderer-version or database migration.

On phone-width screens, the builder is unavailable at the Studio shell boundary. A full-screen message replaces the header, navigation, commands, editor and auxiliary dialogs, including on direct loads. Returning to tablet or desktop width restores the builder from the existing session draft cache. Other Studio resource pages keep their mobile interface.

## 2026-12-10 — Rotation and a shared color picker

Elements needed to turn, so nodes gain an optional `rotation` in degrees, additive to page version 4; as with combined shapes, old runtimes reject it, so a code rollback must keep the reader. Rotation stays a property of each element rather than being baked into geometry, so a turned element keeps its width, height and pins. Every color control now uses Color Picker 01 from shadcn space instead of the browser's color input, for one consistent picker with opacity. The shadcn CLI could not install it into `packages/ui` because it resolves the workspace aliases through the package exports, so the registry item was installed into a scratch project and its files copied in, with imports pointed at `@texivora/ui` and adjusted for the Radix select and strict index checks.

## 2026-12-10 — Canvas selection and zoom in the Studio session, and a project bar

Selected elements, zoom and the focused pane were URL search state, which put them in every shared link and mixed them across tabs. They now live in a per-tab Studio session: one validated JSON object in session storage, keyed by project and page, which also holds each page's unsaved draft and each project's sidebar state, so switching tabs without saving can build on it. This is a deliberate exception to the rule that view state belongs in the URL; canvas mode, companion pages, preview and the inspector stay in the URL. The header also gained a second bar for the open project's controls, because one bar could not fit tabs, search and the editor's controls on smaller screens.

## 2026-12-11 — Fixes from the first automated review of the stack

An automated review of the stacked pull requests found bugs that are fixed together in one follow-up branch rather than in each pull request.

- **Studio session and sign-out.** The session key now starts with `texivora-`, so account cleanup removes it, and cleanup also clears the in-memory copies: the session cache and every page's undo history. Closing a project's tab forgets its session even with no drafts. Drafts are restored after hydration, since the server cannot read session storage.
- **Undo history** is kept per open page in memory, so it survives switching pages and canvases, and edits on a companion canvas can be undone. Changes that change nothing no longer clear Redo, and undo does nothing behind an open dialog.
- **Pins to both sides** keep both insets through the optional `right` and `bottom` position fields. This is an additive page field: older runtimes reject documents that use it, so a rollback must keep the newer reader, as for rotation. Published pages let the root's children fill the page height, so bottom and center pins follow the window; the renderer version is now 6.
- **Combined shapes** open one level at a time, keep their parts' sizes when fitted, fit inside stacks, let their parts move to negative offsets, and take the bottom shape by paint order. Links to a part lead to the whole shape.
- **Site addresses.** The Worker resolves a site's exact address under the older rules before reading a version address, so older addresses such as `launch-v0` or `go-v1` keep working. New site addresses are limited to 52 characters so every release has a version address.
- **Publishing.** An automatic publish commits only while auto publish is still on, so a rollback wins a race with it. When Home was deleted, the page that takes over `/` gives up its pinned path in the same release. Changing a published project to CMS or API/backend unpublishes it in the same audited batch, instead of leaving a live site that could not be unpublished. Studio offers publishing only where a sites bucket is bound.
- **Format and parts plans.** The 1024 size-class cut is a deliberate choice rather than Material's 840. The parts backfill gives every project a Web app, because every project already has a Home page, and site slugs, live releases and page slugs become per target and per app. Native apps follow the Expo direction, which supersedes the earlier Capacitor and Tauri candidates.

Not changed yet: the releases page still lists the newest 500 releases without paging, and Studio cannot tell when an older site's address takes a release's version address. Neither affects production, where publishing is not on yet.

## 2026-12-11 — Local email through Wrangler instead of Mailpit

Mailpit was the only reason local development and browser tests needed Docker once D1 replaced PostgreSQL. Wrangler simulates the `send_email` binding locally: it sends nothing and keeps each message in its Local Explorer. Studio's local configuration and the browser tests now use `EMAIL_DELIVERY=cloudflare` with that simulated binding, so they run the same delivery code as production, and the access tests read invitations from the Local Explorer's sent-email API.

The `mailpit` delivery mode, `MAILPIT_URL` and the Docker Compose file are removed; the legacy PostgreSQL service went with the Compose file. An existing `.dev.vars` that sets `EMAIL_DELIVERY="mailpit"` is rejected at startup and needs that line removed, while a leftover `MAILPIT_URL` is ignored. The tests depend on the Local Explorer's API, which Wrangler marks as local tooling; if a Wrangler update changes it, the access tests fail rather than pass silently.

## 2026-12-11 — Group-aware canvas selection

Grouping had no effect on the canvas: a click selected the deepest element, so dragging moved one child out of its group. Canvas selection now follows Figma. A click selects the outermost group around the element, and dragging moves that group. Double-click steps one level into it, and Ctrl/Cmd-click selects the deepest element under the pointer. Once inside a group, clicking a sibling stays at that level, and clicking outside the group returns to the top level. Shift-click is now the only multi-select toggle on the canvas, because Ctrl/Cmd-click selects deeply. The Layers panel and keyboard selection still select exactly the chosen element. No document or storage change.

This was first written before combined shapes, in a pull request that stayed outside the stack and was left behind when the stack merged. It is rebuilt on the combined shapes' click rule, so groups and combined shapes share one rule for which level a click selects. Double-click steps in from what a click there selects rather than from the stored selection, so it works before the first click's selection reaches the session. Combined shapes keep picking their part under the pointer on double-click.

## 2026-12-12 — UI components compose instead of taking configuration props

Many presentational components had grown custom props that only rebuilt markup the caller could write, such as option arrays, `label` and `description` strings and invented change handlers. They were hard to restyle and to extend. UI-only components are now families of primitives that take children, `className` and their element's native props. A wrapper sets its defaults in its parameter destructuring, so a caller can override any of them, and passes the rest through. Single-use bars and lists, such as the text alignment choices, the history buttons and the release list, are written out where they are used.

Components that own behavior keep the props that behavior needs. `SizeInput` and `SpacingInput` convert values, `AlignmentBar`, `ShapeBar`, `SelectionInspector` and `CanvasMenu` run selection actions, and `PublishForm` owns its form. Their roots still take native props. Number fields share `NumberInput`, with the native `onChange` and an `inputNumber` helper that reads a valid number from the field. No document or storage change.

## 2026-12-16 — Scoped variables, page links and query workbench

Step 5 of the page-data plan stores project variables as revision-checked documents and immutable revisions (migration 0025). Queries are checked trees with collection and field IDs, revalidated when changed. Fixed values and address parameters share the same scoped variable contract. Scopes reach selected pages, entire app parts or the whole project. Browser-tab query drafts are separate from saved variables; Apply live edits controls what the canvas previews. Page document version 10 stores text templates, image/description links and repeated-list references by variable and column ID. Earlier versions convert on read; rollback must keep the version 10 reader. New page links must name variables offered to that page in the same project; already-saved missing references remain editable and render their placeholder content. Canvas reads use development data only and respect the actual page scope in companion panes. Published data resolution remains step 7; static releases continue to render placeholder content.

The Data screen keeps collections and rows above an optional query workbench. Its dock resizes the content above rather than covering it; maximize fills project content and Restore keeps the previous height. Query editor and results are horizontal peers. Selected-step controls belong to the graph, and React Flow remains the engine with its supported hideAttribution option. The shared pane renderer omits the redundant Data toolbar through a schema-backed option. Open/maximized state is validated URL state; dock height is local workbench state. Query and variable identities retain dedicated routes.

Live-item mutations wait for explicit acknowledgement once per project and browser-tab session. Shared client mutation wrappers cover forms, table cells, publish/unpublish and single/bulk item deletion. Development writes and reads do not ask. Cancelling, navigation or account cleanup cancels queued writes; only accepting records the acknowledgement. This is an interaction safeguard: authenticated server permissions and transactional audit remain authoritative for every write. No production migration or deployment is performed by this work.

Saved queries print their pinned references for editing even when collection schemas change; submitted query trees still receive strict server validation. Discard remounts the query editor to reset visual steps, applied snapshots and debounce state together. Each canvas retains the last successful full-query data through draft errors, replacing it on success, including empty results; retained data is scoped to project, backend, page and variable scope. Variable drafts keep their original source for conflict checks, and successful saves preserve subsequent edits. Duplicate column names use stable keys in text tokens. Only outer list containers generate repeated canvas copies, keeping nested templates editable without exponential expansion. Collection writes invalidate active project query previews.

## 2026-12-16 — Data workspace interaction corrections

Collections use shadcn Sidebar primitives. Query occupies its footer and toggles the bottom dock, with a right-aligned open/close icon. Resizing changes local height without editing browser history or query parameters. A selected React Flow node expands into its own editor using the existing Motion dependency, and the viewport centers it at a readable scale. Its controls no longer float below a separate summary node. Shared TableState content centers empty and error messages in the space below the table header.

The labeled Live/Development switch controls both collection browsing and Data query previews. This updates the earlier development-only query-editor decision; canvas previews remain development-only. Read-only live queries use the same draft values as the table, with design authorization and project/backend/environment predicates applied on every statement. The preview API defaults to development when environment is omitted. Results and retained rows cannot cross environment boundaries. Sample generation accepts a validated count of 1–100 through a dialog and preserves per-environment item limits and atomic audit writes. These corrections add no database migration.

Further testing exposed competing animation drivers: measured node bounds repeatedly triggered graph layout and camera movements, and the bottom panels were mounted and removed on each toggle. Graph transitions now use one Motion animation toward final node positions and dimensions, with attached edges moving through React Flow. Viewport fitting uses final bounds and waits for workspace resizing to settle. The resizer's imperative group API animates persistent panels, retaining content through close and cancelling an interrupted transition from its current height. Reduced-motion preferences skip both animations. Query header actions replace the extra action bar, node actions share one right-aligned group, Result occupies the last graph rank, and sidebar/table footers share a height. One environment switch remains in the Data header. Ctrl/Cmd+J toggles the query panel from Data and its SQL editor, is listed in keybinding settings, and does not run over an open dialog.

Sample-generation errors remain in the count dialog rather than appearing in a toast, preserving the count for retry and clearing the error when it is edited or the dialog closes. Larger batches previously expanded the atomic address guard into one predicate per sample and exhausted SQL parameters. A single bound JSON slug list now supplies that guard through SQLite's JSON functions; authorization, item capacity, field revision and the audit/write transaction are unchanged. Regression coverage includes 35- and 100-item requests and an inline failed-request retry. No migration is required.

The visual query graph starts with one collection chooser node. Choosing a collection reveals the pipeline and Result; suggestion branches are replaced by contextual plus controls on connections. Each plus opens a circular icon chooser to its right, with tooltip labels and Radix keyboard/focus/dismissal behavior. Motion staggers choices clockwise on open and in reverse on close, including after selection. Deleted nodes remain inert for their brief scale/blur exit before React Flow removes them; new nodes use the matching enter effect. Join UI identities use source keys while route selections retain their existing index contract. Automatic fitting uses React Flow's viewport utility with an explicit 100% maximum, avoiding the previous narrow-chart zoom overshoot. Reduced-motion preferences skip these effects. These interactions need no storage migration. The generic expression-filtering and ordered row-selection requirements are recorded as a follow-up in the page-data plan.

## 2026-12-17 — Component editing and development samples

The project sidebar nests Layers and Variables under the active page or component and lists saved components under the app. Backend names the project part; Data is its workspace, so it appears beneath Backend rather than as a second project link. Planned tools are hidden. Canvas controls use the visible canvas as their collision boundary, and connected React Flow prop panels use horizontal or vertical placement according to available space. A component copy's interaction document stays separate from its expanded render document, preserving its component identity on drag and rotation.

Props are explicit definitions with editable defaults, optional bindings to several compatible elements and temporary editor test values. Saving preserves unbound props and defaults instead of deriving them from the first bound element. Test values are held only by the mounted component editor and never enter saved documents or releases. This changes editing behavior without a storage or document-version migration; an older Studio can still read the same documents but may discard unbound props or recalculate defaults when saving them.

AI sample generation is a source option on the existing collection sample capability, using TanStack AI and its OpenRouter adapter with a pinned free model, explicitly free fallbacks and a server-only key. It sends schema descriptions and an optional brief rather than existing rows. Generated field IDs, types, choices and requested count are checked before the existing transactional development-only write; authorization, collection revision, address uniqueness, capacity and audit checks remain authoritative. Images, links and references remain empty. The development-only AI devtools plugin joins the existing Studio devtools and connects to the Vite server event bus. Provider or validation failures store nothing and offer retry or basic samples, with no silent fallback. Collection creation retains basic samples without calling a provider. No migration, production configuration change or deployment is performed by this work.

## 2026-12-18 — Durable samples, notifications and project explorer

AI sample requests belong to the server. Submitting closes the dialog and shows a toast; the global header bell lists statuses and added/remaining counts with collection and project names. Workspace names and filtering appear when multiple workspaces are available. The authenticated enqueue operation saves an actor-scoped D1 background job before dispatching a stable-ID Cloudflare Workflow. A scheduled outbox dispatcher retries queued requests independently of Studio. Each Workflow step adds at most five development rows and commits progress with those rows, so replay skips committed batches. Each batch rechecks authorization and the collection revision; later failures preserve prior batches and persist a generic failure status without provider details. Notifications remain visible across reloads and devices for the initiating actor while that actor retains design access. Polling observes progress, with active collection queries refreshed and inactive ones marked stale; browser lifetime does not own execution.

Migration `0030_background_jobs.sql` introduces persistent jobs and notification history. Studio's custom Worker entry exports the Workflow and scheduled dispatcher; every environment requires the SAMPLE_JOBS binding and scheduled trigger alongside the server-only OpenRouter key. No production migration or deployment has been run. Older clients retain their synchronous sample operation, but cannot observe the new job notifications.

The project sidebar is an explorer with independently collapsible app, Backend and Resources groups. Apps expose Pages, Components and Releases; Backend exposes Data and collections; Resources contains Theme and Assets. Local search expands matching groups temporarily, while user collapse choices persist per project through navigation and reloads. Page-specific Layers and Variables remain nested under their owning page. Add to project stays at the bottom. This sidebar change needs no database migration.

## 2026-12-18 — Individual sample completion and parallel generation

The sample Workflow now runs four deterministic lanes with an independently retried step per item. Completed items commit immediately, including when earlier requests are still running. A failed item is recorded separately and does not cancel remaining work. The Workflow marks an incomplete job failed only after all lanes settle. Item markers and the aggregate count commit with the row, so out-of-order completion and replay cannot duplicate data or lose increments. Stable per-job item addresses avoid concurrent slug collisions. Migration `0031_background_job_items.sql` adds the item ledger and backfills prior completed positions. Active collection pages consume a typed server-function stream of changed progress snapshots; navigation aborts observation without affecting generation. Notifications on other pages retain metadata polling. This is completion streaming, not partial JSON rendering from the model. The explorer width is 320px on desktop and 288px on smaller screens, with the hover explorer also 320px.

## 2026-12-18 — Adaptive sample concurrency

The fixed four-lane scheduler is replaced by a per-job adaptive pool. It starts with one request, grows by one after a successful concurrency window, halves on failures and respects a server-configured ceiling. Rate-limited responses retain only a bounded retry interval, never response bodies or credentials. HTTP 429 pauses new admissions; existing requests can finish. Failed items retry independently up to two times. Successful completions still commit and stream individually. SAMPLE_GENERATION_MAX_CONCURRENCY defaults to 8 and validates integers 1–32. This is feedback-driven per-job concurrency, not a provider-wide quota reservation shared across jobs.

The pool runs plain asynchronous requests within a durable Workflow scheduling step. After five minutes it stops admitting work, drains in-flight requests and checkpoints pending indices, retry counts, concurrency and cooldown time. Another named step resumes the checkpoint. D1 item markers remain the authority for completed work when a step replays. The scheduling step has a ten-minute timeout and bounded infrastructure retries. No additional schema migration is needed beyond migration 0031.

## 2026-12-18 — Immediate parallel admission

New sample jobs start by filling the smaller of their pending item count and the configured concurrency ceiling, without waiting for a first item to finish. The prior single-request warm-up delayed parallel work. Checkpoints retain the reduced concurrency and cooldown reached through provider feedback; the initial admission rule does not reset backoff on every checkpoint. Completed items still save and stream independently, without waiting for a group to finish. Regression tests hold every initial provider response open and require multiple requests to be in flight before releasing any result.

## 2026-12-18 — Shared provider admission budget

The per-job adaptive concurrency ceiling is removed. Every AI sample request must atomically reserve an OpenRouter request allowance before contacting the generation endpoint, after authorization. Migration 0032 adds provider budget metadata and rolling-window reservations. A single platform-account scope covers jobs, direct samples, free-model fallbacks and callers across Worker instances. OpenRouter's published `:free` policy supplies the 20-per-minute bound, because the key API does not expose RPM; the key API supplies actual remaining daily quota. Provider 429 headers can tighten that bound and set shared cooldown/reset times. Mid-stream SSE 429 errors also defer admissions. Requests which actually reach generation remain charged even if they fail validation or the provider fails. No arbitrary per-job request cap replaces the removed value.

Metadata refresh is leased, cached for one minute, and reconciled conservatively with local reservations, including requests not yet reflected by the provider. Missing or malformed metadata fails closed. UTC rollover refreshes daily quota while preserving the rolling-minute window. Long quota waits checkpoint pending work and sleep durably until the provider reset; quota denials do not spend item retry attempts. Other clients using the account are outside the reservation mechanism and can only be reconciled through metadata refresh or provider feedback. No production migration or deployment has been performed.

## 2026-12-18 — Notification presentation and durable controls

Notifications use a compact divided list with inline workspace/project identity primitives, accessible status icons and restrained status color. Waiting uses an amber icon, progress indicator and short retry time, without colored cards or callout boxes. The filter button exposes workspace and project filters backed by validated URL search. Provider names and provider configuration details stay outside end-user copy, including generation dialogs, errors and unreleased release notes.

Migration 0033 adds durable pause, stop and dismissal state. The initiating actor alone can control a job while retaining project design access. Pausing closes admission atomically with the shared quota reservation; requests already admitted can finish. Stop also blocks later row commits and terminates the Workflow. Resume sends a durable control event; failed delivery is retried by the scheduled dispatcher. Only completed, failed or stopped jobs can be dismissed; unfinished jobs retain their controls. Dismissal never stops work or deletes generated data. Previously dismissed unfinished jobs remain visible until they finish or are stopped. Clear finished acts on the displayed scope. Paused workflows wait for a resume event, with periodic durable-state rechecks after an event timeout. Existing jobs default to active and visible.

## 2026-12-18 — Bound sample steps and reconcile unfinished work

Each scheduling step counts every attempted item, including failed attempts and quota denials, against a conservative D1 query budget: 1,000 queries per paid invocation, 200 reserved for overhead and 40 reserved per attempt. After 20 attempts it drains admitted work and checkpoints the remainder. This is a per-step database bound; shared provider admission still owns request quota. No additional per-job provider concurrency setting is introduced. Regression coverage runs the real database path for a 100-item job through its first checkpoint and checks the query count.

The scheduled dispatcher inspects unfinished Workflow instances in bounded groups and marks incomplete jobs failed when the runtime is errored, terminated or complete. It retains completed items and counts, supports paused jobs whose runtime has failed, and treats status lookup errors as transient. Notifications fetch unfinished jobs independently of the latest 100 terminal jobs, so newer history cannot displace their controls. Collections with no generatable fields fail before quota reservation or network access.

Sample progress invalidates affected project development query previews as well as collection rows; Live previews stay untouched. The explorer offers collection creation only to designers of its displayed project, including flyouts. Explorer filters use validated per-project URL search state retained during Studio navigation, with refresh and Back/Forward support. These changes require no new migration beyond 0033 and do not alter stored collection data or published pages.

## 2026-12-18 - Full stack browser verification

The complete browser suite runs when the stack reaches main; passing checks on a child branch do not establish that this suite passed. Notification data is loaded into the authenticated Studio query cache before hydration. The project header uses its own available width for compact controls and wraps groups at narrow sizes. Its heading can grow or wrap independently so a long state label does not squeeze away the page name. Notification preloading is best-effort; failed reads stay in the notification query cache and do not reject Studio navigation. Component prop popovers track a moving canvas anchor continuously. Canvas geometry tests set exact shape operands after drawing, since zoom changes the logical snapping tolerance, and centering assertions treat positive and negative zero equivalently. Explorer tests scope component insertion to the canvas and identify the active page rather than treating collapsible app groups as navigation links. No database migration or stored document change is required.

## 2026-12-18 - Commit validation and settings tab restoration

The local pre-commit hook now requires formatting and lint, workspace typechecks and unit tests, backend integration tests, and the CI browser suite. Formatters run serially before validation inside lint-staged, with unstaged and untracked work hidden until validation finishes. This validates the formatted index and preserves unrelated local work on success or failure. Chromium launch is checked before expensive suites, with an installation command on failure. A failed command rejects the commit. Git normalizes hook scripts to LF. CI still checks the merged tree and remains authoritative for hosted infrastructure; successful hooks cannot rule out nondeterministic failures or network outages.

Opening a settings URL can restore tabs before or after its client redirect to the masked Studio start page. Both paths restore the existing resource addresses and retain the stored current tab while settings are open. Settings must not overwrite a resource tab or drop its current identity. The ordinary start page still clears the active tab. Browser coverage checks the unchanged resource addresses and selected tab before settings edits as well as the tab count after returning to the page.
