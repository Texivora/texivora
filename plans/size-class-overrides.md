# Size-class overrides plan

This plan details slice 4 of the [platform-neutral documents plan](platform-neutral-documents.md): one page that adapts to phones, tablets and desktops. An element keeps one set of base values and can override some of them for the other size classes. It replaces responsive breakpoints, so the same document can later build native layouts, which cannot honor arbitrary pixel breakpoints.

## Where things are today

Already in place:
- Pages are version 5 documents (`packages/kernel/src/pages.ts`). Elements have sizing modes, positions anchored to their parent, auto layout (`layout`), appearance with theme token references, actions as intents and rotation.
- A page is designed in a device frame: Desktop (1440), Laptop (1280), Tablet (834) or Phone (393). The frame is stored as the root's fixed width.
- Each app has a kind (`web`, `mobile` or `extension`), and its new pages start in its frame (`appFrames` in `packages/kernel/src/parts.ts`): Desktop for web apps, Phone for mobile apps and extensions. `project_parts.settings` is reserved for the base size class, but nothing reads it yet.
- Published pages fill the window. On phones, the page is laid out at its frame's width and scaled to fit (`viewportWidth` in `packages/page-renderer/src/site.ts`), because nothing adapts yet.
- The size classes are confirmed in decision 2 of the format plan: `compact` below 600, `medium` from 600 to below 1024, and `expanded` from 1024.

The gaps:
1. **A page has one layout.** A three-column row on desktop stays three columns on a phone, just smaller.
2. **Phones scale the desktop page down** instead of laying it out for their width.
3. **Nothing can be hidden at some widths**, such as a desktop navigation bar replaced by a phone menu.

## Decisions

Confirmed on 2026-12-14.

1. **The base size class comes from the app's kind.** Web apps are desktop-first, so base values are `expanded` and overrides apply to `medium` and `compact`. Mobile apps and extensions are phone-first, so base values are `compact` and overrides apply to `medium` and `expanded`. This is decision 1 of the format plan. Storing it in `project_parts.settings` waits for the composable projects plan's "copy as a mobile app", which is the first feature that changes it.
2. **Overrides cascade away from the base.** In a web app, `compact` starts from `medium`'s values, which start from the base. A change made for tablets therefore also applies to phones unless phones override it again. This is how desktop-first CSS media queries work, and it avoids repeating the same override in two classes. Phone-first apps cascade the other way.
3. **An override changes how an element looks, never what it is.** It may change sizing, position, layout, appearance, rotation and visibility. It may not change an element's type, parent, order, text or action, as the format plan states. Every size class shows the same content in the same order, which keeps reading order and screen readers consistent. Content that differs is two elements, each hidden where it doesn't belong.
4. **Overrides merge field by field.** An override of `layout` can change only its direction; one of `padding` only its top. `width`, `height` and `position` are replaced whole, because their fields only make sense together. An override cannot remove a base value, only replace it: no fill on phones is `transparent`.
5. **Visibility is a field like the others.** Elements gain an optional `hidden`. Hidden in the base and shown in an override gives an element that only appears on phones. Hidden elements take no space.
6. **Overrides can refer to theme tokens**, with the same value types as the base. A heading that is too big on phones switches to a smaller text style in its `compact` override. Text styles whose sizes vary by size class can come later as part of the theme, if switching styles proves tedious.
7. **Overrides are document version 6.** An older runtime would ignore them and render every class the same, so a code rollback must reject them instead, as decision 2 of the theme plan did for token references. Version 5 converts to version 6 unchanged. The renderer version goes up too, so existing releases stay byte-identical.
8. **Pages scale on phones until they adapt.** A published page uses the device's width once it has an override for a narrower class than its base, or is in a phone-first app. Other pages keep today's frame-width scaling, so live sites don't change until their owners adapt them.
9. **Adding or deleting an element affects every size class.** The structure is shared (decision 3). Adding an element while editing `compact` adds it everywhere; to have it only on phones, hide it in the base. Deleting asks first when the element is visible in other classes, and offers to hide it in this class instead.

## Design

### Document

```json
{
  "id": "row",
  "layout": { "direction": "horizontal", "gap": 24 },
  "overrides": {
    "medium": { "layout": { "gap": 16 } },
    "compact": {
      "layout": { "direction": "vertical" },
      "width": { "mode": "fill" }
    }
  }
}
```

The kernel adds:
- `hidden?: boolean` on every element;
- `overrides?: Partial<Record<SizeClass, NodeOverride>>`, where `NodeOverride` holds optional `width`, `height`, `position`, `rotation`, `hidden`, and partial `layout` (including per-side `padding`) and `appearance`. The schema rejects any other field. A document does not know its app's base, so the schema accepts an override for every class; resolution ignores the base class's, and Studio never writes one;
- `sizeClasses`, the three classes with their lower bounds, and `baseSizeClass(kind)`;
- `resolveNode(node, sizeClass, base)`, which applies the cascade (decision 2) and returns a plain node with no `overrides`. Studio's canvas, the inspector and the web translator all draw from resolved nodes, so they agree;
- token checks (`tokenUses`, `missingTokens`) that read overrides too, so deleting a token used only on phones is still refused and publishing still checks it.

Validation runs per class on resolved nodes: for example, a combined shape's children must stay shapes, and a root keeps no position, in every class.

### Web translator

`renderPage` renders the base class as today, then adds one media query per other class, containing only the declarations that differ from the class it cascades from. A web app emits `@media (max-width: 1023.98px)` for `medium` and `@media (max-width: 599.98px)` for `compact`; a phone-first app emits `min-width` queries the other way. `hidden` becomes `display: none`. Content heights, which free containers and the root's minimum height depend on, are computed per class.

The viewport meta tag follows decision 8: `width=device-width` for pages that adapt, today's frame width for the rest.

The renderer version goes up, and a test checks that a version 5 page without overrides renders byte-identical markup and styles.

### Studio

- **Size class switcher.** The canvas header gets Desktop, Tablet and Phone, the three classes in plain words, with the base marked. The choice is view state in the URL (`size`), like the color scheme. The page previews at the class's width: the page's frame for the base, 834 for `medium` and 393 for `compact`, unless the frame is narrower.
- **Editing writes overrides.** With a non-base class selected, every inspector change and every canvas move or resize writes that class's override instead of the base. A banner over the canvas says which class is being edited, so changes don't land in the wrong place unnoticed.
- **Overridden fields are marked.** The inspector marks a field that differs from the class it cascades from, with a menu to reset it. The layer list marks elements hidden in this class and dims them.
- **Hide in this size class** is an action on the element, next to deleting it (decision 9).
- **Overview and split view** show one class per canvas; split view can put the same page's two classes side by side by giving each pane its own `size`.
- **Drafts and saving** are unchanged: overrides are part of the page document.

## Delivery

Each step is one stacked pull request with its own changeset, tests and docs.

1. **Kernel.** Version 6 with `hidden` and `overrides`, `resolveNode`, the cascade, per-class validation, token checks over overrides, and conversion from version 5. Unit tests cover the cascade in both directions and every overridable field.
2. **Web translator.** Media queries, `hidden`, per-class content heights and the viewport rule, with a new renderer version. Snapshot tests per class and a byte-identical test for pages without overrides.
3. **Studio preview.** The size class switcher and canvases drawing resolved nodes at the class's width, read-only for non-base classes.
4. **Studio editing.** Writing overrides from the inspector and canvas, override markers and reset, hiding in a class, and the delete prompt. Browser tests cover editing a phone layout and publishing it.

## Status

Decisions confirmed on 2026-12-14.

Step 1 is implemented. The kernel reads version 4 and 5 pages as version 6, which adds `hidden` and `overrides` (`nodeOverride`). `packages/kernel/src/size-classes.ts` has the classes and their widths, `baseSizeClass`, `sizeClassOrder`, `cascadesFrom`, `resolveNode` and `resolveDocument`. The schema refuses overrides that would change what an element is, a layout on anything but a rectangle, a placed or hidden page, and a combined shape losing its fixed size or free layout. `tokenUses` and `missingTokens` read overrides, so deleting a token used only on phones is refused and publishing checks it. Nothing writes overrides yet.

Step 2 is implemented, as renderer version 8. Rules that differ by size class go into one media query per class, each covering only that class's widths, rather than overriding the base in cascading queries: a class then never has to reset a declaration another set. Pages without overrides render byte-identical. A combined shape's outline is drawn from its own geometry and stretches to its size in each class, because SVG paths cannot change by media query.

Step 3 is implemented. The project header has a size class switcher (Desktop, Tablet and Phone, with the app's base marked) whenever an app is open; below 1024 pixels it is one button showing the current class, with a menu, and the Publish button keeps only its icon so the project bar still fits. The choice is the `size` search parameter, kept while moving around the project, and leaving it unset shows each app's base. Every page canvas, companion boards included, draws `resolveDocument` for the chosen class at the class's preview width: 393 for `compact`, 834 for `medium` and 1280 for `expanded`, or the page's own frame when it already falls in that class. Step 4 is implemented. In another class, every editor works on the resolved page and `editInSizeClass` (`apps/studio/src/routes/_studio/projects/-utils/size-overrides.ts`) writes each change back as that class's override, dropping fields that match the class it cascades from. Text, parents, actions, order, and new or deleted elements change every class; an element moved to a new parent is placed anew in every class. A cleared fill or border is written as `transparent` or 0; clearing a field with no such value, such as a font size, is refused with a message. The Position, Size, Layout and Appearance sections show a marker when the class overrides them, with a menu to reset to the class it cascades from. The inspector's eye button hides or shows an element in the class (in the base, the element itself), the layer list dims hidden elements, and the canvas leaves them out. Deleting in another class asks first when the element still shows elsewhere, and offers to hide it there instead. A banner says which class is being edited. The Frame chooser shows only in the base. Browser tests adapt a page for phones and check the published site at phone and desktop widths.

## Risks

- **Editing in the wrong class.** Changes made while a non-base class is selected land in an override. The banner, the markers and reset are the mitigation; browser tests should cover switching classes mid-edit.
- **Free containers.** Absolutely positioned children are placed against their parent's size, which changes per class. Positions can be overridden, but pages with many free elements will need more overrides than auto-layout ones.
- **Frames and classes both describe width.** The frame is where the base design starts; the switcher previews the other classes. A web page designed in the Phone frame still has an `expanded` base. If that confuses people, the frame chooser can later become the switcher.
- **Cascade surprises.** Decision 2 means a tablet change reaches phones. The inspector's markers show which class a value comes from.
