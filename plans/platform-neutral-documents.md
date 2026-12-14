# Platform-neutral page documents plan

This plan changes the page document format so one document can build for the web, browser extensions and native iOS and Android apps. iOS and Android are confirmed future build targets. Today's version 3 format describes a web page drawn on a fixed 1200 by 800 board, with CSS units, absolute pixel positions and web URLs. That works for Studio and static publishing, but it cannot become a native app layout. The format should change now, while documents are still drafts and nothing is published.

## Goal

A page document describes intent that every target can carry out: stack these elements with a gap, fill the parent's width, use the brand color, scroll to this section. It never describes how one platform achieves it. Each target has a translator that turns the document into its own output. Web CSS is the first output, not the source format.

## Model

The model follows Unity's: the project and its documents are platform-neutral, targets carry their own settings and overrides, and each target's build hands off to that platform's own toolchain. For native apps that means writing out an Expo project, not building iOS or Android apps directly.

| Unity                                          | Texivora                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| Scenes and assets in a platform-neutral format | Version 4 page documents                                               |
| Build Profiles and Player Settings             | Target profiles: bundle ID, icons, permissions, signing, store details |
| Per-platform asset overrides                   | Per-target and per-size-class overrides on elements                    |
| Exported Xcode and Gradle projects             | Exported web output, extension bundles and Expo projects               |
| Native plugins per platform                    | Plugins declare what they need on each target                          |
| Addressables                                   | Over-the-air document and asset updates                                |

## Scope

- Document version 4, with conversion from versions 1–3 on read.
- One unit, the logical pixel. Sizing modes instead of CSS units.
- Auto layout as the default, with absolute positioning as an explicit choice relative to the parent.
- Design tokens in a project theme, referenced by elements.
- Size-class overrides for responsive layouts.
- Actions as intents rather than web URLs.
- A target capability table and a translator contract, with the web renderer as the first translator.

## Out of scope

Native, extension and PWA build targets themselves, images and media, form inputs, component definitions, animations and interaction states other than pressed and focused. The format leaves room for each, and each is a later slice.

## Proposed decisions

These must be confirmed before slice 1 starts, because slice 1 writes them into stored documents. On 2026-12-09 the size-class boundaries (2) and the project-scoped theme (5) were confirmed, along with finishing publishing before slice 1. The base size class (1) became an app setting in the [composable projects plan](composable-projects.md). Absolute positioning (3), converted pages keeping their look (4) and the curated font list (6) were confirmed on 2026-12-10.

1. **Base size class per app.** An element's base values apply at every width, and overrides apply to the other size classes. The base is a setting of the app that owns the page, as described in the [composable projects plan](composable-projects.md): web apps are desktop-first, so base values are `expanded`, and mobile apps are phone-first, so base values are `compact`. Existing pages were drawn at 1200 pixels wide and join the default web app, so they convert without change. An app can switch base without loss, because every size class's final values can be calculated and re-expressed from the other end.
2. **Size classes, not arbitrary breakpoints.** Three named classes: `compact` below 600, `medium` from 600 to below 1024, and `expanded` from 1024. The 1024 cut is deliberate, so tablets in landscape get the desktop layout; Material's window size classes put the start of `expanded` at 840dp instead. Compact and the rest map onto Apple's compact and regular size classes. Named classes keep overrides portable; a native target cannot honor a breakpoint at an arbitrary pixel width the way CSS can.
3. **Keep absolute positioning.** Overlays, badges and decorative shapes need it. Absolute children are positioned against their parent, with a horizontal and vertical anchor, instead of against the design board.
4. **Converted pages keep their look.** Version 3 free-layout pages become version 4 free-layout containers with absolute children and a fixed-width root. They render exactly as before, and the owner switches them to auto layout when ready. New pages start with a vertical auto-layout root that fills the width, with a 1200-pixel maximum content width.
5. **Theme belongs to the project.** Each project gets one versioned theme document. Workspace-level themes shared across projects can come later as a default the project theme extends.
6. **Fonts come from a curated list of bundleable families.** Native apps must ship font files, so a font is only offered if its license allows bundling. Open Font License families from Google Fonts are the starting set, alongside the platform system font.

## Design

### Units and sizing

Every length is a number of logical pixels: one CSS pixel, one iOS point and one Android `dp` are the same physical size. `rem`, `em`, `vw` and `vh` are removed.

Width and height each take a sizing mode:

- `{ mode: 'fixed', value }`: an exact size.
- `{ mode: 'fill' }`: take the available space in the parent. In a stack, the space is shared between filling siblings.
- `{ mode: 'hug' }`: fit the element's content. This is the default height for text and stacks.
- `{ mode: 'relative', percent }`: a percentage of the parent's size.

Optional `min` and `max` limits apply to any mode. Root `max` width provides the centered content column.

### Layout

A rectangle's `layout` replaces the version 3 `layout`, `gap` and `padding` fields:

```ts
type Layout = {
  direction: 'vertical' | 'horizontal' | 'free';
  gap: number;
  padding: { top: number; right: number; bottom: number; left: number };
  align: 'start' | 'center' | 'end' | 'stretch';
  justify: 'start' | 'center' | 'end' | 'space-between';
  wrap: boolean;
};
```

`vertical` and `horizontal` are a flexbox subset. React Native lays out with Yoga, a cross-platform flexbox engine, so this subset translates directly. CSS Grid is not part of the model because Yoga has no grid.

A child of a stack flows by default. Any child can opt out with `position: { mode: 'absolute', x, y, horizontal, vertical }`. `horizontal` is `left`, `right`, `center` or `stretch`, and `vertical` is `top`, `bottom`, `center` or `stretch`. These match Figma constraints, so an absolute badge pinned to a card's top-right corner stays there when the card resizes. Children of a `free` container are always absolute.

Document order is stacking order. There is no z-index.

### Appearance and tokens

Appearance keeps version 3's fixed set of properties and adds:

- separate padding per side, through `layout`;
- radius per corner;
- one shadow from a fixed set of elevations, because iOS, Android and web draw shadows differently and elevation steps translate predictably;
- letter spacing.

Any color, spacing, radius or text style value can be a token reference instead of a raw value:

```json
{ "fill": { "token": "color.surface" }, "radius": { "token": "radius.card" } }
```

The project theme defines the tokens:

- colors, each with light and dark values;
- a spacing scale;
- radii;
- text styles: font family, size, weight, line height and letter spacing.

Its structure follows the W3C Design Tokens format, so the web translator can emit CSS custom properties and a native translator can emit a theme object. The theme is a versioned document with revisions and audit, like pages.

Version 3 values stay as raw values when converted. Nothing is turned into tokens automatically.

### Responsive overrides

An element can carry `overrides`, keyed by size class:

```json
{
  "layout": { "direction": "horizontal", "gap": 24 },
  "overrides": {
    "compact": { "layout": { "direction": "vertical" }, "hidden": false }
  }
}
```

An override may change sizing, position, layout, appearance and visibility. It may not change an element's type, parent, text or action, so every size class shows the same content. The editor previews each size class at a representative width.

### Actions as intents

| Version 4 action                       | Replaces       | Web            | Native                           |
| -------------------------------------- | -------------- | -------------- | -------------------------------- |
| `{ type: 'navigate', pageId }`         | `page` action  | Relative link  | Stack navigation                 |
| `{ type: 'openUrl', url }`             | `http(s)` URL  | Link           | In-app browser or system browser |
| `{ type: 'email', address, subject? }` | `mailto:` URL  | `mailto:` link | Mail composer                    |
| `{ type: 'call', phone }`              | `tel:` URL     | `tel:` link    | Dialer                           |
| `{ type: 'scrollTo', nodeId }`         | `#section` URL | Anchor link    | Scroll view offset               |

`scrollTo` names an element by ID rather than by layer name, so renaming a layer never breaks a link. Version 3 `#section` actions convert to the element whose layer name produces the same section ID. When no element matches, the action is dropped, and the conversion reports it so Studio can tell the owner.

### Targets and translators

The kernel exports a capability table for each target: `web` now, then `extension`, `ios` and `android` as they land. Each target lists the elements, sizing modes, appearance properties, actions and states it supports. A build validates the documents against the target's table. Unsupported features are build errors by default. A plugin or element can declare a documented fallback, such as hover styles being ignored on touch targets, and those become warnings.

`packages/page-renderer` becomes the web translator. The translator contract is a pure function from a release's documents, theme and target profile to a list of output files, like `renderSite` already returns. Studio's canvas keeps its own React markup for editing but uses the same style resolution, as it does today.

Every release already stores a renderer version. Releases will also store the document version they were built from, so changing translators never silently changes a live release.

### Conversion from version 3

Conversion runs on read, like the version 1 and 2 conversions. Stored history is never rewritten, and saving appends a version 4 revision.

- **Lengths:**
  - `px` keeps its value;
  - `%` becomes `relative`;
  - `rem` multiplies by 16, and `em` by the element's own font size (32 for headings);
  - `vw` and `vh` resolve against the 1200 by 800 board.
- **The root:** keeps a fixed width when its width was fixed. A content-sized root becomes `hug` height with its stored height as the minimum; for free containers, hug covers absolutely placed children too, measured as `contentHeight` does, so the page keeps the height it has today. Root `%` lengths resolve against the 1200 by 800 board, as they render today, and fonts keep their family names.
- **Free layout:** free rectangles become `free` containers. Their children keep their pixel positions with `left` and `top` anchors.
- **Stacks:** vertical and horizontal rectangles keep their direction and gap. A single padding value applies to all four sides. `align` becomes `start` and `justify` becomes `start`, matching how they render today.
- **Actions:** each converts by the action table above.
- **Lossy cases:**
  - viewport units become fixed pixels;
  - unmatched section links are dropped.

  Both are listed in the conversion report rather than failing the read.

A version 3 reader stays in place permanently, so old revisions remain readable. Old runtimes cannot read version 4, so a code rollback must keep the version 4 reader, as with earlier versions.

## Delivery sequence

Each slice is one stacked pull request with its own changeset, tests and docs.

1. **Format version 4.** The kernel schema, conversion from version 3 with a report, the web translator and Studio reading and saving version 4. Converted pages must look the same in Studio preview and in published output. Snapshot and conversion tests cover every version 3 feature.
2. **Auto-layout editing.** Stack and free containers in the canvas: dragging to reorder within stacks, fill, hug and fixed controls, alignment and padding controls, absolute positioning with anchors, and snapping that understands stacks. New pages default to a vertical stack. This slice changes the editor the most. The [auto-layout editing plan](auto-layout-editing.md) details it.
3. **Theme and tokens.** The project theme document, a theme editor and token pickers in the inspector, with light and dark previews. The [theme and tokens plan](theme-and-tokens.md) details it.
4. **Size-class overrides.** Size-class switching in the canvas, override editing in the inspector, and override output in the web translator. The [size-class overrides plan](size-class-overrides.md) details it.
5. **Target capabilities.** The capability table, build validation in publishing, and the translator contract written down for later targets.

## Status

Slices 1 and 2 are implemented. Slice 2 is recorded in the [decision register](../docs/decisions.md) and the [auto-layout editing plan](auto-layout-editing.md); new pages now start as a vertical stack (migration `0016`).

The kernel defines version 4 (`currentPageDocument`) and reads versions 1 to 3 through `convertPositionedPage`, which reports viewport lengths, percentage spacing and dropped section links as notes. `em` lengths convert at the element's inherited font size rather than a flat 16. The web translator renders version 4, and a renderer test checks that a converted version 3 landing page produces byte-identical markup and styles. Studio reads and saves version 4: the inspector edits sizing modes, positions and pixel spacing, switching a container between stack and free removes or measures its children's positions, and conversion notes appear when an older page opens. Releases record their document version (migration `0012`).

Deferred from slice 1:
- Per-corner radius, elevation shadows and letter spacing are not in version 4 yet. They are optional fields, so they can be added with the theme slice without a new version.
- A stretch anchor insets both sides by the same offset. Separate insets can come later if the editor needs them.

## Relation to publishing

The [static site publishing plan](static-site-publishing.md) is in progress: the renderer package and publish operations exist, and the sites Worker, Studio publishing UI and docs remain. Publishing does not depend on this plan, because each release pins its renderer version. Publishing steps 3–5 can therefore finish first on version 3. Slice 1 then updates the web translator, and new releases build from version 4. The publishing plan's next responsive step is replaced by slices 2 and 4 here.

## Completion evidence

For each slice:
- run formatting, lint, typecheck, unit, integration and browser tests, and the changeset check;
- show converted version 3 pages rendering unchanged in Studio and in published output.

Slice 1 also needs tests that read every stored version.

## Risks

- **Editor complexity:** auto layout changes dragging, snapping and selection, which were built for free positioning. Slice 2 needs the most browser coverage.
- **Conversion fidelity:** converted pages must look identical. Snapshot comparisons of version 3 and converted version 4 output are the guard.
- **Text metrics:** fonts measure differently across platforms, so hug sizing can differ by a few pixels between web and native. Designs should not depend on exact text widths.
- **Native constraints leaking into web:** some web-only features, such as hover, grid and blend modes, will be requested. They must come in as capabilities limited to one target, not as base format features.
