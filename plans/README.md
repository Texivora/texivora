# Plans

Each plan describes one area of work: what it is for, the decisions behind it, the steps in order and where each step stands. The [roadmap](../docs/roadmap.md) orders the milestones, and the [decision register](../docs/decisions.md) records what changed from a plan and why.

## Continue here

The active plan is [plugin-first Studio](plugin-first-studio.md). Step 1, plugins that work together, and step 2, workspace members, tables of plugins and plugins for a whole workspace, are built. Step 3, what a plugin needs to bring a whole feature, is built too, apart from picking an element in the devtools. Step 4 of its [order](plugin-first-studio.md#order), Permissions as a plugin, is built: a workspace makes its own roles, and its owner locks elements, and hides pages and elements from a role. Step 5, SEO and Fonts, is built too: a site and each of its pages have their own title, description and share image, and a project adds fonts from an open catalog or its own files. Step 6, Studio's screens as plugins, is under way: UI plugins say what they draw, and the screens of SEO and Fonts are made of them. Continue with the parts of the sidebar.

Two plans have work left that comes after it or needs an operator. In [static site essentials](static-site-essentials.md), that is step 8 of its [order](static-site-essentials.md#order), custom domains: only its production setup is left, which needs an operator. Step 9, themes through an agent, is built: it is step 1 of the [agents and chat plan](agents-and-chat.md), and still has to be tried on Cloudflare's network. Steps 2 and 3 of that plan, reading a project and building a new app, are built too, and step 4, what moving a site needs, is built too. Step 5, icon packs and plugins from Studio, is under way: open icon packs and SVG files can be added, and the owner of a workspace can edit its plugins, change the icons of their own packs, and choose which projects use them. Step 6, working beside an agent, is under way too: Studio says when an agent made something, and what an agent changes, adds or deletes in an app is reviewed before it is saved. A person can also let an agent save its own drafts. Studio says what an agent saved by itself, too. Watching it work live is left. Upgrading icon packs, the last part of step 6, waits until a pack has a newer version.

How to deliver each step is in [AGENTS.md](../AGENTS.md): one stacked pull request per part, with tests, docs, a changeset and screenshots, watched until its checks and review are done.

## Every plan

| Plan                                                        | Stands                                                                                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Static site essentials](static-site-essentials.md)         | Steps 1 to 5 and 7 done, and step 6 but for upgrades; step 8 needs its production setup.                                                                      |
| [Agents and chat](agents-and-chat.md)                       | Step 1, which is step 9 of static site essentials, is built, but not yet tried on Cloudflare. Steps 2 to 4 are built too, 5 and 6 are being built.            |
| [Page data](page-data.md)                                   | Steps 1 to 5 done. Step 6 done. Step 7 done, as step 3 of static site essentials.                                                                             |
| [Components](components.md)                                 | Steps 1 to 5 done. Step 6, variants and slots, waits until static sites are done. Step 7's Not found and Error pages are done.                                |
| [Static site publishing](static-site-publishing.md)         | Done. Deploying into an owner's own Cloudflare account is a later slice.                                                                                      |
| [Platform-neutral documents](platform-neutral-documents.md) | Slices 1 to 4 done. Slice 5, target capabilities, waits for a second build target.                                                                            |
| [Auto-layout editing](auto-layout-editing.md)               | Done, apart from dragging padding and gaps on the canvas.                                                                                                     |
| [Theme and tokens](theme-and-tokens.md)                     | Done. Theme import is step 5 of static site essentials.                                                                                                       |
| [Size-class overrides](size-class-overrides.md)             | Done.                                                                                                                                                         |
| [Adaptive layouts](adaptive-layouts.md)                     | Done, apart from vertical pins.                                                                                                                               |
| [Composable projects](composable-projects.md)               | Slices 1 to 3 done. The backend editor, device preview and native builds each need their own plan.                                                            |
| [Studio tabs and split view](studio-tabs-and-split-view.md) | Slice 1 and most of slice 2 done. The row layout picker, dragging rows into panes, more templates and linked panes are left, none of them scheduled.          |
| [Data binding](data-binding.md)                             | Steps 1 to 3 done. Steps 4 to 6 were replaced by the page data plan.                                                                                          |
| [Plugin-first Studio](plugin-first-studio.md)               | **Active.** Steps 1 to 5 are built, and step 6 is under way. Studio, roles and permissions as plugins that work together.                                     |
| [Notes runtime](notes-runtime.md)                           | The backend proof is done. Its Studio screens were superseded; Notes returns through plugin contributions after icon packs, step 6 of static site essentials. |

Writing a new plan: start with where things are today, then the goal, the decisions, the steps as pull requests, how each is tested, and a Status section kept current as steps land. Add it to the table above and link it from the roadmap.
