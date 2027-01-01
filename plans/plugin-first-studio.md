# Plugin-first Studio plan

Make Studio the first app built from Texivora's plugins. A plugin says what it does and where it goes, plugins work with each other, and people can use the same plugins in the apps they build.

This is the active plan. The [status](#status) says what is built.

## Goal

- **A new plugin changes nothing outside its own folder,** as long as it uses placeholders, settings and actions that exist.
- **Plugins build on each other** through what they offer, never by importing each other's code.
- **A workspace makes its own roles,** and says what each can and can't do, down to one element of a page.
- **Studio is a list of plugins and a layout.** Another list makes another Studio, such as a simpler one for clients.

An example to build towards: someone makes an app for a client and invites them. The client can change the site, but not the footer, and does not see the Theme screen or a page that is still a draft idea.

## Where things are today

- **A plugin can bring icons and element actions.** An element action names a setting and its values. Texivora knows one setting, `colorScheme` (`packages/kernel/src/plugin-actions.ts`), and leaves out actions for any other.
- **Adding the first element action touched the whole app.** The pull request for Theme toggle changed 64 files, 4 of them in the plugin's folder. Much of that was groundwork, but the next setting would need changes to the kernel and the renderer again.
- **Plugins are installed in a project.** A workspace can have plugins of its own (`workspace_plugins`) and choose which projects may install them. A plugin cannot work for the workspace itself.
- **Studio's screens are written into Studio:** the sidebar, the menu of project resources, the inspector and the canvas.
- **Roles were fixed.** Designer, Editor and Viewer, and five permissions, were in the kernel. A grant or an invitation stores the role's name. The workspace's owner can do everything.
- **A role covers a whole project.** Nothing can be locked or hidden on its own. Saving a page needs `design`, so an Editor cannot change text that is on a page.
- **A workspace is already a tenant,** and every project belongs to one. It has an owner but no members: others are invited to one project at a time.
- **Notes has a table of its own,** tied to an installation, but the core database package defines it.
- **Published pages are static or rendered on request.** The sites Worker has no sign-in and never sets a cookie.

## Words

| Word             | Meaning                                                                                                                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Placeholder**  | A named spot that says what can go in it, such as "actions of an element" or "sections of the inspector". The [components plan](components.md) calls the open spots of a component _slots_, so this plan does not use that word. |
| **Contribution** | What a plugin puts in a placeholder                                                                                                                                                                                              |
| **Action**       | Something that can be done, with a name, an input and what it is done to: `editor.editPages`                                                                                                                                     |
| **Setting**      | A value that a plugin owns and others may change: the theme's color scheme                                                                                                                                                       |
| **Component**    | A piece of UI that a plugin offers, such as a card. Other plugins give it its content and what it does.                                                                                                                          |
| **Rule**         | A role can or can't do an action to something                                                                                                                                                                                    |
| **Lock**         | A rule that stops changes to an element, or to some of its properties                                                                                                                                                            |

## Decisions

### What the core keeps

Everything else can be a plugin, including sign-in, permissions, saving, undo and publishing. The core only:

1. **Loads plugins** and connects what one offers to what another uses.
2. **Has one checkpoint for every change and every read.** Each plugin tells the core which actions it has. Permissions reads that list and decides the answer, and the core enforces it, so no plugin can skip the check. If Permissions fails or is missing, only the workspace's owner gets in.
3. **Keeps tenants apart,** and has a plain recovery screen where anyone can turn off a plugin that breaks Studio, for their own browser. What it decides on the server stays in force.
4. **Has one placeholder of its own, the empty screen.** A layout plugin fills it. Studio's offers the sidebar, the toolbar and the main area, which other plugins fill in turn. An app that someone builds starts from the same empty screen, with another layout plugin.

### How plugins fit together

- **A plugin declares up to three things:** what it has, which plugins it `uses`, and what it `contributes` to which placeholder. Each is optional.
- **What it has is plain objects, grouped by what they are:** `queries`, `actions`, `components`, `placeholders` and `settings`. Others can use them, apart from a query, action or component with `internal: true`. A name is used once in a plugin.
- **The first plugins use nothing.** They only have things for others to use. A query is an action that only reads. Every other plugin builds on those below it.
- **`uses` shares only what is not internal,** with its types, and never its internal code. Theme toggle knows that there is a color scheme to change, but not how Theme stores it.
- **Plugins cannot use each other in a circle.** `uses` takes a plugin that is defined already, so a circle cannot be written. If two need each other, what they share moves into a third below them. Plugins that are stored as data will need a check for circles, once they can use others.
- **The SDK names no feature.** It knows placeholders, settings and actions in general. The plugin that owns one describes it with a schema.
- **Placeholders and settings belong to plugins,** apart from the empty screen. The editor offers the placeholder "actions of an element", and Theme offers the setting "color scheme".
- **Contributions add, and do not replace.** Letting a plugin replace a part comes later, one placeholder at a time, because two plugins could want the same one.
- **A plugin that others use cannot be removed first.** Studio names what still uses it, as it does for icon packs today.

The names below are not final:

```ts
// These two use nothing, and only offer.
export const theme = definePlugin({
  name: 'Theme',
  author: 'Texivora',
  settings: {
    colorScheme: { options: ['light', 'dark', 'system'] },
  },
});

export const editor = definePlugin({
  name: 'Editor',
  author: 'Texivora',
  placeholders: {
    elementActions: { accepts: elementAction },
  },
});

// This one builds on both.
export const themeToggle = definePlugin({
  name: 'Theme toggle',
  author: 'Texivora',
  uses: { theme, editor },
  contributes: ({ theme, editor }) => [
    editor.elementActions.add({
      key: 'toggleTheme',
      label: 'Toggle theme',
      does: theme.colorScheme.cycle(['light', 'dark']),
    }),
  ],
});
```

### UI and what it does

Every part of Studio's screens comes from a plugin, and so does what it does. Three kinds of plugin keep those apart, so each can be used again:

| Kind              | Example        | Knows                                                          |
| ----------------- | -------------- | -------------------------------------------------------------- |
| **UI**            | Card           | How a card looks, and nothing about projects                   |
| **Functionality** | Projects       | How to list, open and create projects, and nothing about cards |
| **Feature**       | Open a project | Which card, which action, and where it goes                    |

```ts
export const card = definePlugin({
  name: 'Card',
  author: 'Texivora',
  components: {
    card: { props: cardProps },
  },
});

export const projects = definePlugin({
  name: 'Projects',
  author: 'Texivora',
  queries: {
    list: { label: 'See projects', output: z.array(project) },
  },
  actions: {
    open: { label: 'Open projects', input: projectId },
  },
});

export const openProject = definePlugin({
  name: 'Open a project',
  author: 'Texivora',
  uses: { home, card, picker, projects },
  contributes: ({ home, card, picker, projects }) => [
    home.main.add({
      key: 'openProject',
      view: card.card({
        icon: 'folder',
        label: 'Open a project',
        onPress: picker.open({ from: projects.list, then: projects.open }),
      }),
    }),
  ],
});
```

- **A component is a function of its content.** It returns a description of what to show, which any placeholder that accepts it can hold. The core draws it with the UI plugin's code.
- **A feature chooses what happens, and does not own it.** Opening a project stays in Projects, so the card, the search and an agent share one action and one permission check.
- **A placeholder can limit what it accepts.** The home screen takes any component, and the narrow bar on the left only icon buttons, so a plugin cannot break the layout.
- **A plugin's code has up to two parts** beside its definition: what runs on the server (`defineServer`, which the SDK has) and how its components are drawn in the browser (`defineViews`, which is new). A feature needs neither.
- **Many small plugins are fine.** Installing one also installs what it uses, and the Plugins page shows features first, with the plugins they build on out of the way.

### Drawing a component

`components` draws nothing. It says that a component exists and which props it takes, so the server, the Plugins page and agents can read a definition without loading React. One without props is `{}`. With `internal: true`, only its own plugin can use it.

The plugin's `views.tsx` has the React for each one, and a missing or unknown view is a type error:

```tsx
export const permissionsViews = defineViews(permissions, {
  rolesScreen: RolesScreen,
  roleChoice: ({ person }) => <RoleChoice person={person} />,
  targetRules: ({ target }) => <TargetRules target={target} />,
  targetMark: ({ target }) => <TargetMark target={target} />,
});
```

What `contributes` puts in a placeholder says who gives the props:

| Written as          | Who gives the props                                            |
| ------------------- | -------------------------------------------------------------- |
| `own.rolesScreen()` | The plugin, there and then. One with props is called with them |
| `own.roleChoice`    | The placeholder, when it draws it: Workspace passes the person |

- **Either way it is stored as plain data:** which component, and its props if it has them already.
- **A placeholder says which props it gives,** so a component that needs others is a type error.
- **Studio draws a placeholder without knowing who is in it.** It leaves out what the person may not do, loads a plugin's views when they are first needed, checks the props, and keeps an error inside the part that failed.
- **`defineViews` is in the SDK's React package,** `@texivora/plugin-sdk-react`, so server code never loads React.
- **Props are declared as in react-layout,** with a schema for each one. The SDK uses its validator, `@jfdevelops/react-layout-validator`, which needs no React, and refuses props that a component does not have. The rest of react-layout is for the parts of one app that are known when it is written, so the SDK does not need it until a view wants its render states.

### Styling a component

[UI plugins](#ui-plugins) are kept together in `plugins/ui`, such as `plugins/ui/card`. Each has parts with a name, and whoever uses it styles them with CSS:

```ts
card({
  icon: 'folder',
  label: 'Open a project',
  css: {
    root: `
      background: linear-gradient(135deg, var(--primary), transparent);

      &:hover { transform: translateY(-2px); }
      @container (width < 300px) { padding: 0.5rem; }
    `,
    icon: `color: var(--primary);`,
  },
});
```

- **It is real CSS,** with states, animations, pseudo-elements and container queries. A fixed list of style options would only get people so far.
- **It names parts, and never what is inside them.** The core keeps the CSS to its part, so it cannot change the rest of Studio, and a UI plugin can be rebuilt as long as its parts keep their names.
- **The theme's values are CSS variables.** A UI plugin uses them by default, so it follows the theme until someone chooses otherwise.
- **Variants are shortcuts:** CSS for common looks, with a name. The CSS of whoever uses the component wins over them.
- **CSS does not change what a component contains.** A component offers placeholders for that, such as one for a badge. For something else entirely, there is another UI plugin.
- **CSS of plugins by others is limited.** It cannot load files from other sites, which can track people, or cover anything outside its own spot.
- **Locks read it too.** The core can tell which properties the CSS sets, and so which groups it changes.

### UI plugins

A UI plugin has a type of its own, `ui`. It is one component, and its definition says what it draws:

```ts
export const row = definePlugin({
  type: 'ui',
  name: 'Row',
  props: { label: z.string(), onPress: doneBy() },
  render: ({ html, props }) =>
    html.button({
      part: 'root',
      onClick: props.onPress,
      css: 'display: flex; gap: 0.5rem;',
      children: [html.span({ part: 'label', children: props.label })],
    }),
});

export const sidebarItem = definePlugin({
  type: 'ui',
  name: 'Sidebar item',
  uses: { row },
  props: { label: z.string(), onPress: doneBy() },
  render: ({ row, props }) =>
    row({
      label: props.label,
      onPress: props.onPress,
      css: { root: 'border-radius: 0.75rem;' },
    }),
});
```

- **It draws elements, or another UI plugin.** Its parts follow from that, so nobody lists them.
- **What it draws is kept as plain data.** `render` runs once, with `when` and `each` for what depends on a prop. A UI plugin can then be stored, compared and drawn without running its code.
- **CSS is a text or a list,** where `when` and `match` choose by a prop: `css: ['gap: 0.5rem;', when(props.isActive, 'background: var(--accent);')]`. A later one wins, and the CSS of whoever uses it comes last.
- **Only elements and attributes that run nothing are there,** and a link can't run code either.
- **One that needs state or a library leaves out `render`,** such as a dialog or something to drag. Code draws it.
- **All of ours are made from Base,** in `plugins/ui/base`: a surface, a row, text, an icon, a heading and a stack. A change there changes all of Studio.

### Components that take components

Most of Studio is a component around another one, so a component can be a value:

- **A prop can be a component,** which says what it needs, such as an action and whether it is active.
- **Some of the props can be filled in,** and the rest left for whoever draws it: `sidebarItem.with({ label: 'Theme' })`.
- **An action can be given with its input,** such as `tabs.open.with({ screen: 'theme' })`, for a button that takes one without any.

### The settings screen

SEO showed what goes wrong without one: every screen put its own layout together, so it did not match the others. The two sides, the sections and the bar to save are UI plugins in `plugins/ui/settings`, and each screen only fills them.

- **A plugin's own screen can use them in its code,** with things inside, and not only place them somewhere.
- **Their look comes from the pages that Studio has.** SEO and Fonts use them.
- **One thing to change or do is an action row,** in `plugins/ui/action-row`: a title, and a description and an action where they are needed. SEO, Fonts, Permissions, all pages of the settings and the right sidebar of the editor use it, with a small one for the sidebar.

### The sidebar and tabs

Three plugins, of which the first two know nothing of each other:

- **Sidebar** has a placeholder for each group, such as `project`, and the order in them. The groups `project` and `app` are in the menu beside the project's name. Its parts are UI plugins of their own: the item, the group, the search, the header and the footer. Anyone can use them elsewhere.
- **Tabs** has the screens, and what opens them. Closing and reopening are added once a plugin needs them. A screen does not need anything in the sidebar: a page or a collection can be one too.
- **Tab link** joins them. It takes any component that can be pressed and makes it open a tab: a click, a middle click, "Open in new tab", and whether it is the active one.

```ts
uses: { sidebar, sidebarItem, tabs, tabLink },
contributes: ({ sidebar, sidebarItem, tabs, tabLink }, own) => [
  tabs.screens.add({
    key: 'theme',
    title: 'Theme',
    summary: 'Project theme',
    icon: 'palette',
  }),
  sidebar.project.add({
    key: 'theme',
    label: 'Theme',
    view: tabLink.link.with({
      opens: 'theme',
      item: sidebarItem.with({ label: 'Theme', icon: 'palette' }),
    }),
  }),
],
```

- **The sidebar decides the order,** and not the order in which plugins are loaded. What someone arranged by dragging comes first. Otherwise it goes by label within a group, and a new plugin joins the end of its group. An entry has no number for its place, as plugins would have to guess each other's.
- **No screen has code for tabs,** and Tabs does not know which screens there are.
- **What a screen shows is still Studio's own** for Theme, Assets and Plugins. The first plugin that brings one adds `view` to `screens`, and one address in Studio that draws any of them.

### The home screen, as an example

| On the screen                               | What it is                                               | Plugin                            |
| ------------------------------------------- | -------------------------------------------------------- | --------------------------------- |
| The bar on the left and the panel beside it | Placeholders                                             | Studio's layout                   |
| An icon in the bar                          | An icon button                                           | The feature whose screen it opens |
| "Projects" and its list, in the panel       | A list, filled by a query                                | A feature that uses Projects      |
| Logo and name                               | A component                                              | Branding                          |
| The four cards                              | The same card, four times                                | One feature for each              |
| Search                                      | A component, with a placeholder for results and commands | Search                            |

### Code in plugins

- **Plugins by others only describe what they do.** Texivora can check a description, and an agent can write one. Such a plugin combines what other plugins offer, components included, so it can make real screens. It cannot do something entirely new.
- **Our own plugins may contain code,** because they ship with Texivora and are reviewed with it.
- **Code by others comes later.** It needs isolation first, which is a project of its own. The contract stays the same: such a plugin offers, uses and contributes like ours do.

### One kind of rule

A rule has a role, an action, a target, and whether it allows or forbids. Permissions, locks and hiding are all rules.

- **Each plugin names its own actions.** Permissions can then control a plugin it has never heard of.
- **A role starts with everything or with nothing,** and its rules add exceptions. Whoever makes the role chooses, in the Permissions plugin.
- **Who can see whom is a rule too.** Accounts offers an action to see people, so a role can see everyone in the workspace, only those in the same project, or nobody. The core has no opinion on it.
- **"Can't" wins over "can".**
- **A rule remembers who set it.** Only they, or someone above them, can lift it. The order is Texivora, the workspace's owner, people the owner lets manage roles, and then everyone else. Nobody can give a role more than they have themselves.
- **The owner cannot be removed or limited by a role,** so nobody can lock everyone out.
- **An agent never gets more than the person it works for,** and can never change roles, rules or locks. What a person lets agents do by themselves stays a separate choice.

### The Permissions plugin

It is defined like every other plugin, and all of the feature is in its folder: tables, server code, screens and tests.

- **Taking it out needs no other change,** apart from the lockfile. Without its folder, there are no roles, locks or hidden elements, and everything else still builds. Only the owner of a workspace gets in then.
- **Nothing imports it.** The core asks whichever plugin answers its checkpoint. The backend and Studio have no code for roles, locks or hiding.
- **It knows no other feature.** It never says "page" or "text". A plugin says what can be done to what, and Permissions stores and shows rules about that.
- **There is one table of rules.** A role that can't publish, a locked footer and a hidden page are the same kind of row, with another action and target.

```ts
export const permissions = definePlugin({
  type: 'feature',
  name: 'Permissions',
  author: 'Texivora',
  about: {
    description: 'Decides what each person in a workspace can see and do.',
  },
  uses: { core, workspace, editor },

  queries: {
    roles: { label: 'See roles', output: z.array(role) },
    rules: { label: 'See locks', input: target, output: z.array(rule) },
    /** Every rule that counts for someone. The core reads it once a request. */
    rulesOf: {
      label: 'See what someone can do',
      input: person,
      output: z.array(rule),
      internal: true,
    },
  },
  actions: {
    saveRole: { label: 'Make and change roles', input: roleInput },
    deleteRole: { label: 'Delete roles', input: roleId },
    giveRole: { label: 'Give people a role', input: assignment },
    setRules: { label: 'Lock and hide things', input: targetRules },
  },
  components: {
    rolesScreen: { internal: true },
    roleChoice: { props: { person }, internal: true },
    targetRules: { props: { target }, internal: true },
    targetMark: { props: { target }, internal: true },
  },

  contributes: ({ core, workspace, editor }, own) => [
    // The core asks this before every read and every change.
    core.checkpoint.add({ key: 'rules', decides: own.rulesOf }),

    workspace.settings.add({
      key: 'roles',
      label: 'Roles',
      view: own.rolesScreen(),
      needs: own.saveRole,
    }),
    workspace.personAccess.add({ key: 'role', view: own.roleChoice }),

    // Locking and hiding are one control, for an element or a whole page.
    editor.elementControls.add({
      key: 'rules',
      view: own.targetRules,
      needs: own.setRules,
    }),
    editor.pageSettings.add({
      key: 'rules',
      view: own.targetRules,
      needs: own.setRules,
    }),
    editor.layerMarks.add({ key: 'rules', view: own.targetMark }),
  ],
});
```

Its server code has a function for each query and action. The checkpoint is a placeholder like any other, which takes a query of the plugin that decides:

```ts
export const permissionsServer = defineServer(permissions, {
  tables: { roles, rules, assignments },
  queries: { roles: …, rules: …, rulesOf: ({ tables }, person) => … },
  actions: { saveRole: …, deleteRole: …, giveRole: …, setRules: … },
});
```

A rule names an action that some plugin offers, and what it is about:

| Rule                     | `action`                | `target`   | `parts`    | `allows` |
| ------------------------ | ----------------------- | ---------- | ---------- | -------- |
| Clients can't publish    | `workspace.publishSite` | Everything |            | No       |
| The footer is locked     | `editor.change`         | An element | All        | No       |
| Only its text can change | `editor.change`         | An element | All others | No       |
| A page is hidden         | `editor.view`           | A page     |            | No       |

**Who does what:**

| Part            | Job                                                                                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core**        | Asks the checkpoint, refuses what it does not allow, and checks in the same write that the rules are still the ones it read. The owner always gets in.           |
| **Editor**      | Offers `view` and `change` with their targets and parts. It compares the page before and after to know what changed, leaves out what is hidden and puts it back. |
| **Permissions** | Keeps roles and rules, answers what counts for someone, and has the screens for them.                                                                            |
| **Workspace**   | Has the people, and the placeholders for sections of the settings and for what a person can do.                                                                  |

### The Updates plugin

It says which version is running, checks for a newer one, and updates to it. It is small, and has to work both in Studio and in an app that someone makes.

- **The core answers what depends on the place:** the running version, the newest one, what changed, and how to refresh. In Studio these are Studio's releases, and refreshing saves drafts first. In a published app they are what its owner published.
- **Updates has the rest:** the version, "Check for updates" and "Update", as components and actions. It only asks the core, and never names Studio.
- **A plugin of its own puts them in Studio,** at the bottom of the settings sidebar and in the side rail. Both offer a placeholder for it.
- **In an app, the designer places them,** like everything that a plugin offers a site. This needs the last step.
- **Refreshing stays in the core,** so Studio can still get a fix when a plugin is broken.

### The SEO plugin

What search engines, browser tabs and shared links show of an app. Published pages only have a title and a description today.

- **For the app:** a favicon, a default title and description, a default share image, and whether search engines may list it.
- **For each page:** its own title, description and share image, with a preview of the search result and the shared link. The pages of a collection can take these from its fields.
- **The core offers a placeholder for the head of a page.** A plugin gives it values, such as a title or an image, and never HTML. The core writes the tags, so a plugin cannot break a page or run code in it.
- **The titles and descriptions that pages have** move to the plugin without changing a published site.

### The Fonts plugin

Text could only use seven fonts, which were a fixed list in the kernel.

- **It works like open icon packs:** search a catalog, add a font, and use it in text styles and in the inspector. A font file of your own can be uploaded too.
- **The files are served with the site,** so visitors never contact another company for them.
- **Only fonts whose license allows bundling are offered,** as the [document format](platform-neutral-documents.md) asks for native apps.
- **The core offers a placeholder for fonts,** in place of its fixed list. Pages keep the fonts that they use.

### Devtools for plugins

An inspector of the plugins that the current page uses. It is the panel "Plugins" of Studio's devtools, with the plugins, placeholders, components and calls of a page. The rest of this comes later.

- **It shows** the plugins on the page and who installed them, each placeholder with what fills it and what was left out and why, and the queries and actions that ran. Sensitive values are hidden.
- **Picking an element on the page** shows its plugin, component and props.
- **What draws and runs plugins reports what it did,** so the inspector does not work it out again.
- **It is in the SDK,** for everyone who writes plugins, and a panel of TanStack Devtools, which Studio has.
- **In development only at first.** In a live app it would show how that works inside.

### Errors of a plugin

`definePlugin` makes an error for each query, action, component and placeholder, so an error says which part of which plugin failed, and at what: its input, the permission, running, its output, the connection or drawing. A plugin sets up nothing.

- **`notes.isError(error)`** tells whether an error is of that plugin.
- **An author can give a reason** for people to read, with `new notes.errors.create('A title can have 500 characters.')`.
- **What caused it stays on the server,** for its logs. A browser gets the rest. Studio passes that on with the first screen that calls a plugin's server code, which is Permissions.

### Versions of plugins

A plugin gets its next version by itself. The SDK knows everything that a plugin offers, so it can tell how much changed since the last version, and follows semver:

| What changed                                        | Version   | A project that has it                     |
| --------------------------------------------------- | --------- | ----------------------------------------- |
| Nothing that others see, such as a fix or a text    | 1.2.**1** | Can update                                |
| Something new is offered                            | 1.**3**.0 | Can update                                |
| Something is gone, or takes or gives something else | **2**.0.0 | Is asked first, and told what would break |

- **`version` in `definePlugin` is optional, and says where a plugin starts.** Without it, that is 1.0.0.
- **The next version is worked out when a plugin is released,** by comparing it with the last release. So each release keeps its definition.
- **`pnpm plugins:release` writes those definitions to a generated file** in the plugin's folder, with the version that it worked out. The commit hook runs it. Nobody edits the file, and it is committed, because a build that starts from nothing could not know the last release. The checks fail when it is out of date. Only plugins that projects can install have one; the others are always as new as Texivora.
- **The author can make the step larger, and never smaller.** The SDK does not see when something works differently behind the same definition.
- **The plugin creator in Studio does the same,** and says why, such as that an action is gone which two projects use.
- **Projects keep the version that they have** until they update. Studio has no button for that yet. It has to name what would break before a major version.
- **A maintained library compares and raises versions,** also those of icon packs.

### Locks

- **A lock covers an element and everything inside it,** or some groups of properties: text, colors, size, position, links. One definition does both, and can leave out a group, such as "everything but the text".
- **A group covers every version of a property,** for each screen size and each state.
- **A locked element cannot be deleted, moved to another parent or replaced.** The same goes for what contains it, as far as that would delete it.
- **Locks are stored apart from the page.** Studio saves whole documents, so a lock inside one could be removed by the save it should stop. The server compares the saved page with the new one.
- **An edit of a component is refused if it changes a locked copy.** Changes to the theme are allowed, because one locked color should not freeze the theme.

### Can't view

- **The server leaves out what someone may not see.** A name, a search result, a screenshot and an agent's outline count too.
- **Saving puts hidden elements back.** Someone who cannot see an element sends a page without it, and that must not delete it. The save is refused if the server cannot tell where the element belongs.
- **Studio's own screens follow the actions.** A contribution names the action it needs, and is not shown to someone who may not do it. Hiding it is never the protection: the action itself is refused.

### Data

Roles belong to the workspace, so "Client" is made once and given to different people in different projects.

| Table               | Plugin      | Holds                                                                                    |
| ------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| `workspace_members` | Accounts    | Who belongs to a workspace                                                               |
| `roles`             | Permissions | A role's name, its workspace, and whether it starts with everything or nothing           |
| `rules`             | Permissions | A role or everyone, an action, a target and its parts, whether it allows, and who set it |
| `role_assignments`  | Permissions | A person, a role, and a project, or no project for the whole workspace                   |

- **One table for all tenants.** It is made when the plugin ships, not when someone installs it. Each row names its workspace, and foreign keys keep a role and its assignments in the same one.
- **The core adds the tenant to every query.** D1 has no row-level security, so a plugin must not be able to forget it.
- **A plugin's package has its tables and migrations.** One list still orders all migrations.
- **A plugin writes through `commit` only.** The core checks in the same write that the person may still do it, and records it. What a query or an action gets as `tables` can only read.
- **Only our plugins have tables.** Others describe their data, and the core stores it.

### Published apps

- **The same Permissions plugin works in an app that someone builds,** with that app's own roles and people.
- **Its people are never stored with Texivora's accounts.** Each app's data is kept apart from Studio's database.
- **Only pages with rules lose their static file:**

| Page                      | How it is served                                          |
| ------------------------- | --------------------------------------------------------- |
| No rules                  | Static, as today                                          |
| The whole page is limited | Rendered ahead, and sent after the visitor is checked     |
| Some elements are limited | Rendered on request, without what the visitor may not see |

If the Permissions plugin of an app fails or is removed, its limited pages close, as in Studio. Limited pages and their images stay out of shared caches, the sitemap and public storage addresses.

## Order

Each step is one or more stacked pull requests, and each leaves `main` deployable.

1. **Placeholders, settings and shared actions**
   - The SDK's contract for offering, using and contributing, and the part of the core that connects plugins.
   - Element actions become the first placeholder, and the color scheme the first setting that a plugin offers.
   - Theme toggle moves to it. Plugins that are installed keep working, and so do pages that use them.
   - **Done when** a second plugin with an element action is added without a change outside its folder.
2. **Members, workspace plugins and tables of plugins**
   - Workspace members, and plugins that work for a workspace.
   - Queries that always name the tenant, and Notes' table moved into its plugin.
3. **What a plugin needs to bring a whole feature**
   - In the SDK: actions, queries and components that a plugin offers, `defineViews` to draw them, and server code that can work for a workspace and has the plugin's tables.
   - In the core: the checkpoint, the list of actions made from what plugins offer in place of the one in the kernel, and drawing the views of a plugin in a placeholder.
   - Workspace and Editor become plugins that offer the placeholders and actions that Permissions uses. Their screens stay where they are until step 6.
   - [Devtools](#devtools-for-plugins), made and tried with Updates: plugins, placeholders and calls first, and picking an element after that. Why someone may not see something comes with Permissions.
   - In the SDK, last: [versions](#versions-of-plugins) that follow from what changed, before Permissions gets its first one.
   - **Done when** Notes, which has actions and a table, and [Updates](#the-updates-plugin), which has something to see in Studio, each work with only their own folder and the lockfile changed.
4. **Permissions, as a plugin**
   - Roles and giving them to people first, then locks, then hiding. Each is a rule in the same table.
   - The rules, screens and tests from the first attempt move into the plugin's folder, and out of the kernel, the backend and Studio.
   - Studio's own screens follow the action that a contribution needs.
   - **Done when** taking out the plugin's folder removes all of it without another change but the lockfile, and only the owner gets in.
5. **SEO, then Fonts**
   - [SEO](#the-seo-plugin) first, with the placeholder for the head of a page. It is smaller, and every real site needs it.
   - [Fonts](#the-fonts-plugin) next, with the placeholder for fonts.
   - They need plugin views in Studio but not roles, so they can go before step 4 if a site needs them sooner.
   - **Done when** a published site has its own favicon, share image and font, and the kernel names none of them.
6. **Studio's screens as plugins**
   - In the SDK: the type for [UI plugins](#ui-plugins).
   - Then Base, and the [settings screen](#the-settings-screen) for SEO and Fonts.
   - In the SDK: [components that take components](#components-that-take-components).
   - Then the parts of the sidebar, [Sidebar, Tabs and Tab link](#the-sidebar-and-tabs).
   - Then the empty screen, Studio's layout plugin and the recovery screen.
   - The home screen is the first of the others to move. It is small, and has UI, functionality and features in it.
   - Installing what a plugin uses waits for the first plugin that uses another one that people install. Until then, nothing would need it.
   - Then one at a time: Theme, Assets, Data, the inspector's sections, the pages of the settings, and the canvas last.
   - On the canvas, each element remembers which plugin and component it came from, with the props and CSS it was given. Only the HTML or styles that result would not be enough for a [code editor](#later-a-code-editor).
7. **Published apps:** sign-in for visitors, then limited pages, then limited elements.
8. **The activity of a project,** as [agents and chat](agents-and-chat.md#6-working-beside-you) describes. **Built.**
9. **The landing page of Texivora,** last, as it matters least (asked for on 2026-12-30). **Built:**
   - It is made of the UI plugins, so it looks like the product.
   - Two columns: text on the left and the product on the right. It opens with the hero text and image.
   - As someone scrolls, the text changes and the image with it, to show the next part of the product. What now shows editing in a section of its own becomes part of that image.
   - On a small screen, and for people who asked for less motion, each part shows below the other.
10. **The Publish popover** (asked for on 2026-12-30): Domains, Redirects, SEO and Releases open inside it, one at a time, instead of leaving for another screen. The arrow of each turns with it, and each has a way to open it in a new tab. **Built.**
11. **Files of every type** (asked for on 2026-12-30), in the plan for [files and MCP servers](files-and-mcp.md). **Built,** apart from an editor for PDFs, which comes later:
    - A basic Files plugin has what every file needs, such as uploading, replacing, downloading and older versions, at an address that stays the same. Its actions are for people and agents alike.
    - Plugins for one kind of file, such as PDF and LaTeX, build on it and add only what is special about that kind.
    - An uploaded file never runs as a page on Studio's own address.
12. **MCP servers that people make in Studio** (asked for on 2026-12-30), in the same plan. **Built:**
    - A project can have a server of its own, with the tools that its owner chooses.
    - What a tool does comes from the actions of plugins, never from Studio. Its owner sets which ones, on what, and whether the result goes live at once, together or after someone accepts it.
13. **Content for clients:** a CMS in Studio for people who only change content, on top of collections, files and those tools. It has a [plan of its own](content-for-clients.md). **The words and images of pages are built,** and so are a sidebar with only content and items in the tools for agents.
14. **Browse project plugins by category.** The project Plugins page shows the whole list below the category cards. Choosing a card filters the list at a dedicated category URL. Author, built-in source, installation and update filters use the catalog the project already has access to. Opening details from a category preserves the browse context.

Steps 1 to 4 give the client example. Step 7 is the largest and has a [plan of its own](published-apps.md).

"Made with Texivora" is not a step. It is a rule set by Texivora, so it needs step 4, and also a paid plan to lift it. Publishing should add it, because an element on the page could be covered or shrunk.

## Later: a code editor

A goal for after step 7, with nothing to build now: Studio shows the canvas as code that reads as if an engineer wrote it, with the plugin SDK and our plugins, such as `<card.card>`. A change on either side shows on the other at once.

These parts are proposals, and not decided yet:

- The data of a page stays what counts, and the code is a second way to see it.
- The code can only be read at first. Editing comes after that, for the part of the language that a page can hold: our plugins, HTML, props, `when` and `each`.

## Tests

- **Connecting plugins:** unit tests, in the SDK, that a missing plugin and anything that a placeholder does not accept are refused.
- **Rules:** unit tests for which rule wins, and who can lift it.
- **Access:** integration tests that every way to write a page respects a lock: Studio, autosave, drafts, agents, components and restoring. Another workspace's roles and rules cannot be read or used.
- **Moving roles over:** for each old role, the same operations are allowed before and after.
- **Saving a page with a hidden element** keeps that element.
- **A rule that changes during a save** stops the save. The check is part of the same write, as it is today.
- **One browser journey:** an owner locks a footer, and the client can change the page but not the footer.

## Risks

- **Placeholders are hard to change once others use them.** Our own plugins use each one before it is offered to others.
- **Too general, too early.** A placeholder is only added with a plugin that needs it.
- **Changing every permission check at once.** The old roles stay the source of truth until the new answers match them, and then the old check goes.
- **Rules cost time on each request.** A person's rules for a project are read once per request, and saves check that they are still current.
- **Two versions of Studio run during a deploy.** The old one must still read grants, so columns are removed in a later release.
- **The SDK is in another repository.** Each contract needs a release there before `main` can use it.
- **Many small plugins can be hard to follow.** An error names the feature it happened in and the plugin whose code failed, and Studio can show what a plugin uses and what uses it.
- **Studio could feel slower** when its screens are plugins. Each one still loads only when it is opened.

## What this changes

The [decision register](../docs/decisions.md#2026-12-28--studio-is-built-from-plugins-that-work-together) records these:

- [Plugin foundation design](../docs/plugin-design.md) says that plugins are headless and that apps own all presentation. Plugins would bring the parts of Studio, UI included. On a site, a plugin still only offers elements and actions, and the designer places them.
- It also says that identity and authorization belong to the platform. Their rules and screens would move to plugins, while enforcing them stays in the core.

## Status

Agreed on 2026-12-28.

- **Step 1 is built.** Theme offers the color scheme, Editor offers the placeholder for element actions, and Theme toggle uses both. A trial plugin with an element action worked with only its own folder and the lockfile changed.
- **A new setting still needs the renderer.** Sites can only change the color scheme.
- **Step 2 is built.** Workspaces have members, and their owner can remove one. Notes defines its own table, and the core adds the tenant to every query of a plugin's table. A workspace's owner can install a plugin once, for every project.
- **Step 3 is built,** apart from picking an element in the devtools, which is left for later. The SDK has components, views, and queries and actions that a plugin offers, and Notes uses them. It has tables and `commit` too, with a Drizzle adapter as a package of its own, and Notes finds and saves its own rows with them. The backend runs the server code of any plugin, and knows none of them. The core has its checkpoint, where plugins decide what someone may do. The list of what people can do comes from the plugins, with a new Workspace plugin beside Editor and Theme. Studio draws the views that plugins put in its placeholders. Updates is the first one, at the bottom of the settings and in the bar on the left. Placeholders of Workspace and Editor come with the plugin that first needs each. A view can use the queries and actions of every plugin in its `uses`, and the devtools show the plugins of a page during development. Plugins are defined with plain objects, and each has its own errors. Plugins that projects can install get their versions from what changed in them.
- **Step 4 is built.** Roles are in `plugins/permissions`, and a workspace can make its own. The kernel, the backend and Studio have none anymore, so without that folder only the owner gets in. What a role allows is in its own row, because it is about no element or page. The owner can also lock elements, or some groups of their properties, which is the table of rules. The same table has which pages and elements are hidden from a role.
- **Step 5 is built.** The core has a placeholder for the head of a site, and `plugins/seo` answers it with a title, a description, an icon, a share image and whether search engines may list the site. Its screen is beside the releases of a site, through a placeholder of the Workspace plugin. Each page has its own title, description and share image, which the plugin keeps in the page through the placeholder `pageSettings` of the Editor plugin. Taking these from the fields of a collection is left. The core also has a placeholder for fonts, and `plugins/fonts` fills it with what every device has, open fonts from a catalog and uploaded files. Its part of the Theme page is the first thing in the placeholder `sections` of the Theme plugin.
- **Step 6 is built,** apart from installing what a plugin uses, which waits for a plugin that needs it. The SDK has UI plugins, and components that take components. Base is in `plugins/ui/base`, with a stack, a surface, a heading, text, a row and an icon. The settings screen is made from it, and SEO and Fonts from that. The parts of the sidebar are in `plugins/ui/sidebar`, and the sidebar of a project is drawn with them. Sidebar, Tabs and Tab link are plugins, and Theme, Assets, Plugins and the screens of a site, such as Releases and SEO, are in the menu beside the project's name through them. Pages, components and data are still Studio's code there. People arrange the entries by dragging. The core has the empty screen, which Studio's layout fills, and there is a recovery screen where a browser turns off plugins. A plugin that fails is tried again and then turned off by itself, with a notice that says what failed and can reinstall it. The home screen is a plugin with places that others fill, and its cards are a UI plugin. Each button of Fonts now shows only to people who can use it. Theme and Assets are screens that plugins bring, through one route for all of them. Data is one too, with routes of its own, and it lists the collections in the sidebar. The sections of the inspector are put in it by a plugin, and so are the pages of the settings and the tools of the canvas. Plugins bring elements for pages, and each remembers its plugin, props and CSS.
- **Notifications are plugins.** Notifications shows what happened, and Notification list is the bell. The bell is made of the UI plugins Button, Popover and Icon. Button and Popover are for all of Studio, which still uses those of `@texivora/ui` elsewhere.
- **Plugins can give values.** The editor has a placeholder for where the value of an element comes from, and Conditions uses it for rules about data. Link preview gives what the page behind a link says about itself. Plugin values can supply what plugins draw, a text or a part of it, an image, and whether an element shows.
- **Step 14's project catalog is built.** Browse categories, filter by author or source, or find the plugins that are installed or have an update. The catalog keeps the project's existing plugin permissions.
- **A first attempt at Permissions was not a plugin.** Roles, locks and hiding were written into the kernel, the backend and Studio, with only their tables in `plugins/permissions`. It came before what a plugin needs to bring a feature, so the [order](#order) now has that first. The attempt is not merged. Its rules, screens and tests moved into the plugin in step 4.
