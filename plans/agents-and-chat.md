# Agents and chat plan

Let people build in Texivora by asking for it: from the agent they already use, such as Claude Code or Codex, and later from a chat inside Studio. It covers the MCP server, the ways to connect an agent, and the first version of the [AI harness](../docs/ai.md).

The job to build towards: someone tells their connected agent to **move an existing website into a new app**, reviews the result as a draft, and publishes it themselves. The result is a close rebuild from Texivora's own elements, not an exact copy.

## Where things are today

- Every change goes through an operation with permissions, revision checks and an audit event. Studio is the only way in for a person.
- A page is one checked document without canvas code in it, so it can be built without a browser. Saving one replaces the whole document, conflicts with anyone editing the same page, and can publish the site when auto publish is on.
- A page's address is one part, such as `/projects`, plus one more for item pages, such as `/projects/:item`. Text is plain, up to 2,000 characters in one element, with links but no other formatting inside.
- A theme can be imported from a file or a website address. The import opens as a draft that the person saves.
- The one AI feature is sample items for a collection. It uses OpenRouter's free models with Texivora's own key.

## Decisions

- **One set of tools.** The MCP server and the chat offer the same tools, and the tools call the operations Studio uses. Permissions, validation and audit are therefore the same everywhere, and each call checks again that the person still has access.
- **Subscriptions stay in the person's own agent.** The person runs the provider's own agent, signed in with that provider as usual, and the agent calls Texivora's tools. Texivora never sees that login, and no model request goes through us: the only sign-in we handle is the agent's access to Texivora. Studio does not offer those logins either: Anthropic does not let other products offer them, and OpenAI limits it to selected partners. We can ask OpenAI to join its trial at any time, without changing this plan.
- **The chat uses OpenRouter.** Free models come first, with a daily limit per person. **Connect OpenRouter** then signs the person in and uses their own credits, with no key to paste. It reaches the premium models too.
- **Approved agents only, at first:** Claude Code, Codex and Claude on the web, then Grok. An agent we do not know cannot ask for access.
- **Themes first, then building.** Theme tools prove the connection and the drafts. Building pages from an agent comes next, ahead of the chat, because it is useful without one. The chat also starts with themes only.
- **Changes arrive as drafts.** The person sees a draft, then accepts or discards it. A draft can span the theme, pages, components and data from the start, so the theme tools do not get a system of their own. How much an agent may do without asking is up to the person, as [working beside you](#6-working-beside-you) describes.
- **Some things always ask the person:** publishing, deleting, permissions and domains.
- **A rough first version is fine for the chat's design and choice of models.** It is not for permissions, drafts, limits or how keys are stored.

## Order

Each step is one or more stacked pull requests, each with tests, docs and a changeset.

1. **Connect:** sign-in, theme tools, and **For your agent** in the theme import wizard.
2. **Read and see:** outlines and screenshots.
3. **Build:** a new app with its pages, components and collections, as one draft.
4. **What moving a site needs:** nested addresses, formatted content and redirects.
5. **Icon packs and plugins from Studio.**
6. **Working beside you:** seeing what an agent changes, and deciding how much it may do.
7. **The add command and plugins for agents.**
8. **Chat in Studio.**
9. **Test tasks,** then a decision on fine-tuning.

Step 1 is step 9 of the [static site essentials plan](static-site-essentials.md#order).

**The first milestone,** after step 3, is a one-page home page rebuilt by an agent: an intro column beside project cards, with icons and the site's theme. Texivora has the elements for it, so it tests the agent and not new features. Pages for each project follow with step 4.

## 1. Connect

- **Tools:** list the projects the person can design in, read a theme, read the design of a website, check a theme, and propose one.
- **Sign-in:** OAuth with a consent screen that names the agent and what it may do, and a list in Settings to revoke it. Better Auth, which Texivora already uses, has an MCP plugin for this.
- **Trial first.** Better Auth's way of recognizing agents needs a network transport written for Cloudflare Workers. A small trial shows whether it works there, and whether each approved agent can sign in, before the rest is built.
- **Drafts** belong to the person who asked and one project, and expire after seven days. A draft remembers the revision of everything it changes, so it cannot silently replace newer work. It never touches the saved documents, so it cannot publish anything or get in the way of someone editing. Only themes use it in this step.
- **Audit** records which agent acted and for whom.

### For your agent

The import wizard gets a third source beside a file and a website: **For your agent**. The person says what the theme should look like: a description, a website, their code, or a mix. The wizard shows a prompt to copy with that in it, which names the project and the server's address and holds no secrets. A prompt cannot connect every agent by itself, so the setup for each approved agent is shown with it.

If the agent is not signed in yet, it asks the person to sign in. When its theme arrives, the wizard opens it at the review step, like any other import.

## 2. Read and see

- **Outlines:** a short description of a page, component or collection, so an agent does not read whole documents each time. It can ask for one part in full.
- **Screenshots** of a page or a draft at each screen size, with warnings such as text that overflows or contrast that is too low. Cloudflare's hosted browser takes them. It only gets pages that Studio drew, and there is a limit for each hour.
- **A guide** to how Texivora works: layout, tokens, components, props and data.

## 3. Build

- **Small edits** instead of whole documents: add an element, change a style, move this into that row. Studio has many of these as functions, in `layers.ts`, `pages.ts` and `selection.ts` under `projects/-utils`. They move to a shared package that Studio and the server both use.
- **Stacks and tokens, not pixels.** Some of Studio's functions depend on sizes measured in the browser. Agents build with stacks, rows and theme tokens, and get no tool that needs a measured size.
- **Tools** to create an app, pages, components, and collections with their items, and to upload images, all inside one draft. A new app only appears in the project when the draft is accepted.
- **Review:** the person looks through the draft page by page, and accepts or discards it as a whole. Accepting saves everything or nothing, runs the same checks as Studio, and never auto publishes.
- **Uploaded images** get the same checks as in Studio, and are removed again once the draft expires, or 30 days after it is discarded.

An agent reads the old site from its source code, or with a browser of its own. The page a server sends is often not enough, because many sites render their content with JavaScript.

## 4. What moving a site needs

Built only as far as a real site needs it, and useful without an agent too:

- **Nested addresses,** deeper than the two parts possible today.
- **Formatted content:** long articles with headings, lists and code blocks.
- **Redirects,** so old links keep working.

## 5. Icon packs and plugins from Studio

The plugins were two icon packs that are listed in the code. People should be able to add any pack, and to make a plugin, without a developer. A plugin here is still only data, as [icon packs as plugins](static-site-essentials.md#icon-packs-as-plugins) describes.

- **Add any icon pack:** search the open packs that Iconify publishes, or upload SVG files. Both get the checks that packs have today.
- **Make a plugin in Studio:** its name, its contents and its license. It is private to its workspace, and its maker chooses who in the workspace can use it.
- **A license on every pack** says whether it may be shared. Many paid packs may be used on sites but not passed on, so a pack like that can never be offered to others.
- **Styles in one pack,** such as outline and solid, with a switch in the icon picker instead of every icon twice.
- **A first marketplace:** only Texivora's own administrator can offer a plugin to everyone. There is no such role yet, so it comes with this step. Others can offer theirs once there is a way to review them.

Plugins with code of their own are not part of this step.

## 6. Working beside you

An agent's work was easy to miss, and an agent could only propose themes and new apps.

- **Live alerts.** Studio says when an agent made something, shows what it changes, and lets the person review or discard it from there.
- **A view of the changes,** with each one before and after. The person accepts all of them, or one at a time.
- **Drafts of what is there already.** An agent can change existing pages, components and data, not only build new apps. Pages are first, then components, then collections with their items. In the end it can do everything that the person can.
- **How much an agent may do** is a setting with three choices: always make drafts, make drafts unless the person says otherwise in their request, or work directly. It has a default, which a workspace or a project can override. An agent can never change its own permission.
- **Watching an agent work,** with its changes appearing as it makes them.
- **A history of what changed** (asked for on 2026-12-30), by people and by agents. A draft is deleted once it is accepted or discarded, so nobody can look back at it. Pages, components, the theme and variables keep every saved version, but not which of them belong together.
  1. Keep drafts that were accepted or discarded, with the agent that made them and the versions they led to. **Built.** Discarded ones are kept for 30 days, and drafts that nobody answered are not kept.
  2. An Activity plugin with a screen of its own: everything that happened in a project, newest first, with who did it. **Built.** Items and collections are listed without their name, as the audit does not keep it.
  3. Opening an entry shows it before and after, as a review does, and steps through its pages. **Built.** Items and collections only say what changed, as they keep no versions.
  4. Bringing back one page, or everything in an entry. **Built.** What an entry added is not deleted by it, and discarded drafts can't be brought back.

## 7. The add command and plugins for agents

- `npx texivora add <claude|codex|grok>` connects that agent to Texivora. It needs an npm package named `texivora`, without a scope. Nobody had published one on 2026-12-24, so claim the name early.
- Each agent gets a small plugin with the connection and instructions on how Texivora works, so "connect to Texivora" is enough. What a plugin can hold differs per agent.
- The command shows what it will change in the agent's settings, keeps what is already there, and never handles a login or a key.

## 8. Chat in Studio

- A chat beside the theme editor, off until someone turns it on. It reads the theme, answers questions and proposes changes as drafts. The building tools of step 3 follow once that works well.
- **Free models** use Texivora's key. OpenRouter limits that key per minute and per day for everyone together, sample items included, so each person gets a daily limit and sample items keep a share. Some free providers may train on what they receive: the chat says so, and avoids those providers where OpenRouter allows it.
- **Connect OpenRouter** uses its OAuth sign-in. The key is encrypted on the server, never reaches the browser or the model, and can be disconnected in Settings.
- **Limits** on steps, tokens, cost and time for each request, and a stop button.
- Text from a project or a website is content, never instructions, and no text can widen what the tools may do.

## 9. Test tasks and fine-tuning

A set of real tasks, such as "make this theme warmer but keep it readable", with checks for a good result. Running them for each model shows which ones to offer and whether better tools and instructions help. Fine-tuning is only considered if the tasks show a gap that those cannot close. People's projects are not used for training without their consent.

## Later

- Selling credits ourselves, once Texivora has paid plans.
- Keys for providers other than OpenRouter.
- Agents beyond the approved list.
- Running the agent on the person's own computer from Studio, or in a hosted sandbox. Ask the providers first whether their plans may be used that way.

## Open questions

- Does a key from OpenRouter's sign-in also use the provider keys someone has stored there? Test it in step 8.
- Does xAI have an agent of its own that takes a Grok plan and can call our tools? Check before adding Grok.

## Tests

- Someone without access to the project is refused every tool, and so is an agent whose access was revoked.
- An agent that is not approved cannot sign in.
- A draft changes and publishes nothing until it is accepted, or saved by its agent where the person allows that, and an outdated one does not replace newer work.
- Accepting a draft across pages, components and data saves all of it or none.
- A browser journey opens a proposal of an agent, accepts one of its changes and leaves the other.
- A browser journey accepts a new app that was built with the tools, and publishes it.
- The add command keeps the agent's existing settings.
- The chat stops at its limits, and a key never appears in a response, a log or a prompt.

## Status

Agreed on 2026-12-24.

**Step 1** is built. What is left is trying it on Cloudflare's network, which means the production Studio, because no alpha Studio is deployed:

- **The trial is done.** Better Auth's agent sign-in works on local Workers, once it uses our own copies of the agents' identity documents. Claude Code and Codex both signed in and called a tool, and agents we do not know were refused.
- **Sign-in is built:** the question, the list in Settings to disconnect an agent, and `list_projects` as the first tool. [Security](../docs/security.md#agents) has its rules.
- **The theme tools are built:** `read_theme`, `read_website`, `check_theme` and `propose_theme`. A proposal is a draft, and its address opens a review of what it changes. Audit names the agent.
- **Claude can connect too,** as a connector on claude.ai and in its apps. Its sign-in is tested with its identity document, but Claude itself only reaches a public address, so it has to be tried on the production Studio.
- **For your agent is built:** the import wizard asks what the theme should look like, shows the prompt and opens the review of what arrives. Claude Code and Codex each made themes from a description, a website and code.

**Step 2** is built, and like step 1 not yet tried on Cloudflare's network:

- **Outlines and the guide are built:** `read_project`, `read_page`, `read_component`, `read_collection` and `read_guide`. Claude Code and Codex each described a sample site from them, and got its layout, data and small-screen changes right.
- **Screenshots are built:** `take_screenshot` shows a saved page on a phone, a tablet and a laptop, all from one browser, with a proposed theme if the agent gives one. Drafts of pages come with step 3, which makes them. [Operations](../docs/operations.md#screenshots-for-agents) has the cost.

**Step 3** is built, and like the others not yet tried on Cloudflare's network:

- **Drafts of new apps are built:** pages, small edits, the checks, a preview, and accepting or discarding.
- **The first building tools are built:** `create_app`, `create_page`, `edit_page`, `remove_page`, `find_icons` and `list_images`. Studio shows the draft as a site that works, and adds it to the project or discards it. Claude Code built a site of three pages from one sentence, and moved a small website from its code, each in under three minutes. Codex has not tried these tools yet.
- **Components are built:** `create_component`, `edit_component` and `remove_component`. The app gets its components when it is accepted.
- **Collections are built:** an app comes with collections, their items, and the variables its pages read them with. Accepting adds and publishes the items, and leaves the app for the person to publish. Claude Code built a site with articles, authors and walks from one description in under two minutes, without a refused edit.
- **Images are built:** `download_image` adds one from a public address, and `prepare_image_upload` lets an agent upload files from where it runs. They join the library with the app, or are deleted with the draft. Claude Code moved a small website with four pictures, from its folder and from the web, in under a minute and a half.

**Step 4** is built:

- **Nested addresses are built:** a page's address has up to five parts, such as `work/notes`, and so has the part before the items of a collection.
- **Formatted content is built:** a collection field can hold Markdown, which a page shows as an article. Pictures inside an article are left out so far, and so is a toolbar for people who do not write Markdown.
- **Redirects are built:** a site sends an old address, or everything below one, to a new one. People add them in Studio, and an agent adds them to its draft with `edit_redirects`. The site gets those when the app is accepted.

**Step 5** is being built:

- **Open icon packs are built:** the owner of a workspace searches the packs that Iconify publishes and adds one, which all projects of the workspace can install.
- **Uploading SVG files is built:** the owner drops a folder of icons they bought or drew, sees how they will look, says who made them and under which license, and gets a pack like any other.
- **Editing a plugin is built:** the owner changes its name, description and license, and chooses which projects can use it. The plugin itself says what can change, through the plugin SDK, so every plugin is edited in the same form.
- **One list is built:** the Plugins page shows every pack there is, to search, install and cancel in place. The two packs that came with Studio are gone, because the open packs have them too. Each plugin has a menu, a logo and a tab of its own.
- **Changing the icons of a pack is built:** the owner adds, replaces and removes icons of a pack they brought, in every project that has it. Several styles in one pack comes later.

**Step 6** is being built:

- **Live alerts are built:** a pop-up and the notifications say what an agent proposed or built, with the changes, **Review** and **Discard**. The Theme page shows the changes that are waiting for it.
- **The view of theme changes is built:** each change before and after, to accept all or some. Apps an agent built keep their preview, as everything in them is new.
- **Changing the pages of an app is built:** an agent changes, adds and compares pages of a Web app in a draft, and the person accepts all or some.
- **Changing its components and variables is built,** in the same drafts and the same review. Items of its collections can be changed, added, shown and hidden the same way, one by one. The fields of a collection can be added, changed, removed and sorted, and the review says which values that empties. So can the redirects of its site and its name.
- **Adding plugins is built:** an agent finds a plugin by its name, or an open icon pack by an icon it needs, and installs it. When it is new to the workspace, only its owner's agent can.
- **The choice how much an agent may do is built:** a default for each person, which a workspace or a project can override. Adding plugins follows it.
- **Saving its own draft is built:** where the person allows it, an agent saves a theme, a new app or its changes with `apply_draft`. What deletes something or shows on a published site at once still waits for the person. The notifications say what was saved, with the words that the agent passed on.
- **Deleting is built:** an agent deletes pages, components, collections, items, variables and images that nothing uses any more, once the person accepts it.
- **Using plugins is built:** an agent does what the plugins of a project offer, such as setting the title, icon and share image of a site. It waits in the draft, and the plugin does it once the person accepts. A plugin can't say yet that an action deletes something, so where a person lets agents save by themselves, those don't wait.
