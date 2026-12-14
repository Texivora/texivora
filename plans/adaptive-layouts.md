# Adaptive layouts plan

This plan follows the [size-class overrides plan](size-class-overrides.md). With overrides, a page can look different on phones, but only once its owner changes it there by hand. Here every page adapts on its own when it gets narrower. The owner's overrides still win.

## Where things are today

- Pages have three size classes, `compact`, `medium` and `expanded`, and a base class from the app's kind: web apps design for `expanded`, and mobile apps and extensions for `compact`. Overrides cascade away from the base (`resolveNode` in `packages/kernel/src/size-classes.ts`).
- Studio edits each class: the canvas, inspector and layers work on the resolved page, and `editInSizeClass` writes changes back as overrides.
- Elements placed on a free container are pinned left and top (`positionAt` in `apps/studio/src/routes/_studio/projects/-utils/layers.ts`). An element centered on a 1440-pixel desktop page is stored as about 620 pixels from the left. On a phone it keeps that offset and ends up off the screen.
- A published page uses the device's width only once it has an override for a narrower class, or belongs to a phone-first app. Other pages lay out at their frame's width and scale down.

The gaps:
1. **Nothing adapts unless the owner does it.** A desktop page looks like a shrunken desktop on phones until someone overrides most of its elements.
2. **Free placement ignores the width.** Left pins keep pixel offsets, and elements wider than a phone overflow it.
3. **Rows stay rows.** A three-column row stays three columns on a phone.
4. **Type and spacing keep desktop sizes.** A 64-pixel heading and 96 pixels of padding take most of a phone's screen.

## Decisions

Confirmed on 2026-12-14.

1. **Pages adapt by default.** For each class other than the base, a resolved element is its base values, then the automatic adaptation for that class, then the overrides from the base to that class, in cascade order. Overrides always win. The adaptation is computed from the base values and never stored, so better rules improve every page the next time it is published.
2. **Every page adapts, with a switch.** A page's root can turn adaptation off (`adapt: false`), and then that page lays out as it does today. Leaving the switch out means on, so existing pages adapt too. Published sites change only when they are published again, because each release keeps its document and renderer version. The switch makes page documents version 7, and the renderer version goes up.
3. **Free containers stack on phones.** In `compact`, a free container becomes a vertical stack of its children in reading order: top to bottom, then left to right, by their base position. Children keep their size, capped to the width (decision 5). Elements that are overlays stay placed: those pinned to both sides on both axes, such as backgrounds, and those whose base box overlaps a sibling's. In `medium`, free containers keep their placement, and horizontal offsets scale with the container's width wherever the base width is known: the page frame, or a fixed-width container.
4. **Rows wrap and then stack.** In `medium`, horizontal stacks wrap. In `compact`, they become vertical, and children that filled the row's width fill the stack's width instead. Children whose height filled the row hug their content.
5. **Nothing is wider than the screen.** In a narrower class, a fixed width wider than the class allows becomes a fill width with the old value as its maximum: wider than 360 pixels in `compact` and 760 in `medium`. Elements keep their width when they fit.
6. **Type and spacing scale down.** Font sizes above 24 pixels scale by 0.85 in `medium` and 0.7 in `compact`, and never go below 24. Gaps and padding above 16 pixels scale by 0.75 in `medium` and 0.5 in `compact`, and never go below 16. Theme text styles and spacing tokens scale the same way when the renderer and canvas resolve them, so bound elements follow.
7. **Pins are inferred when placing.** When an element is placed, moved or resized in a free container and still has the default left and top pins, Studio picks pins from where it lands. Its center within the snap distance of the parent's center pins it to the center. A box closer to the right edge in the right third pins it to the right. A box spanning at least 60% of the width with both insets under 48 pixels pins it to both sides. Vertical pins work the same way with the top, center and bottom. Once the owner picks a pin in the inspector, moving the element keeps that pin.
8. **Overrides are compared against the adapted values.** An override is written whenever a value differs from the class without that override, adaptation included. Keeping a row horizontal on phones therefore stores `direction: horizontal` for `compact`, even though the base is already horizontal. Reset goes back to the adapted value.
9. **Phone-first apps don't adapt as they get wider yet.** The rules above shrink desktop designs. Adapting phone designs for wider screens, such as a maximum content width, comes later. Smart pins apply to every app.
10. **Adapted fields are marked too.** Inspector sections that adaptation changes in this class show a hollow marker, "Adapted for Phone". Overridden sections keep the filled marker. The page inspector has the **Adapt automatically** switch.

## Design

### Kernel

- `adaptNode(node, size, base, context)` applies decisions 3 to 6 to a base node. `context` holds the parent, the siblings and the parent's base width, where known. `resolveNode` gains the step between the base and the overrides. `resolveDocument` passes the context and does nothing for a page with `adapt: false`.
- Reading order and overlay detection use base boxes, computed from positions and fixed sizes. Elements without a fixed size use the parent's size.
- Version 7 adds `adapt?: boolean` to the root. Version 6 converts unchanged.
- `editInSizeClass` compares against the adapted value of the class without its own override (decision 8).

### Web translator

- Renderer version 9 draws each class from adapted, resolved documents, so the media queries stay as they are. Adapting pages use `width=device-width`.
- Spacing tokens and text styles scale per class through the same factors (decision 6).
- A test checks that a page with `adapt: false` renders exactly as version 8 did.

### Studio

- `positionAt` and creation infer pins (decision 7).
- The canvas, inspector and layers already draw resolved pages, so adaptation shows up in every class.
- Hollow and filled markers, and the page's **Adapt automatically** switch (decision 10).

## Delivery

Each step is one stacked pull request with its own changeset, tests and docs.

1. **Smart pins.** Pins inferred when placing, moving and resizing. Browser test: an element placed in the center stays centered on Tablet and Phone, and one placed against the right edge stays there.
2. **Kernel adaptation.** Version 7, `adaptNode`, the new resolution order, and overrides compared against adapted values. Unit tests cover every rule, overlays, reading order and the switch.
3. **Web translator.** Renderer version 9, token and text-style scaling, and the viewport rule. Snapshot tests per class, and a byte-identical test for pages with the switch off.
4. **Studio.** Adapted markers, the page switch, and browser tests: a desktop page with a centered hero, a three-column row and a free section, checked on Tablet and Phone in Studio and on the published site.

## Status

Step 1 is implemented for horizontal pins: `positionAt` and `addElement` in `apps/studio/src/routes/_studio/projects/-utils/layers.ts` infer them through `inferredHorizontalPin`, and aligning an element to its parent's center pins it there. A new element is pinned when its parent has a known width, such as the page's frame; otherwise its first move pins it. Vertical pins stay as placed for now: a page's height follows its content, so pinning to the bottom or center would move elements as content is added.

## Risks

- **Existing pages change on their next publish.** Most should improve. An owner who wants the old behavior turns the page's switch off. The release history keeps what was live.
- **Reading order can guess wrong.** Free designs with side-by-side columns stack column by column only if their boxes line up. Owners fix the rest with overrides, or by switching the container to a stack.
- **Overlap detection.** Decorative elements that touch a sibling stay placed, which can leave them over the stacked content. The inspector's markers show what adaptation did, so owners can override it.
