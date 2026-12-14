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

Confirmed on 2026-12-14, and revised the same day: responsiveness comes from layouts first. Stacks carry the designer's intent, such as two squares spread apart in a row, so they adapt; freely placed elements only fit the screen and follow their pins. Decision 3 replaces stacking free containers in reading order.

1. **Pages adapt by default.** For each class other than the base, a resolved element is its base values, then the automatic adaptation for that class, then the overrides from the base to that class, in cascade order. Overrides always win. The adaptation is computed from the base values and never stored, so better rules improve every page the next time it is published.
2. **Every page adapts, with a switch.** A page's root can turn adaptation off (`adapt: false`), and then that page lays out as it does today. Leaving the switch out means on, so existing pages adapt too. Published sites change only when they are published again, because each release keeps its document and renderer version. The switch makes page documents version 7, and the renderer version goes up.
3. **Layouts lead; free placement follows its pins.** Stacks adapt by the rules below. Free containers keep their placement in every class: their children follow their pins (decision 7) and fit the screen (decision 5), and anything else is an override. A placed element that has to fill the screen is centered.
4. **Rows wrap and then stack.** In `medium`, horizontal stacks wrap. In `compact`, they become vertical and keep their alignment, so a centered row becomes a centered column. A row spread out with space between keeps its children apart with a gap of at least 24 pixels. A fixed height that fitted the row hugs the column's content. Children that filled the row's height keep the row's inner height when it was fixed, and hug their content otherwise.
5. **Nothing is wider than the screen.** In a narrower class, a fixed width wider than the class allows becomes a fill width with the old value as its maximum: wider than 360 pixels in `compact` and 760 in `medium`. Elements keep their width when they fit.
6. **Type and spacing scale down.** Font sizes above 24 pixels scale by 0.85 in `medium` and 0.7 in `compact`, and never go below 24. Gaps and padding above 16 pixels scale by 0.75 in `medium` and 0.5 in `compact`, and never go below 16. Theme text styles and spacing tokens scale the same way when the renderer and canvas resolve them, so bound elements follow.
7. **Pins are inferred when placing.** When an element is placed, moved or resized in a free container and still has the default left and top pins, Studio picks pins from where it lands. Its center within the snap distance of the parent's center pins it to the center. A box closer to the right edge in the right third pins it to the right. A box spanning at least 60% of the width with both insets under 48 pixels pins it to both sides. Vertical pins work the same way with the top, center and bottom. Once the owner picks a pin in the inspector, moving the element keeps that pin.
8. **Overrides are compared against the adapted values.** An override is written whenever a value differs from the class without that override, adaptation included. Keeping a row horizontal on phones therefore stores `direction: horizontal` for `compact`, even though the base is already horizontal. Reset goes back to the adapted value.
9. **Phone-first apps keep a content column as they get wider.** The rules above shrink desktop designs. A phone design on a tablet or desktop keeps its layout in a centered 640 pixel column while the page's fill spans the screen. The column is the page's **Content width** (`layout.contentWidth`, page documents version 8), which any page can set, so a desktop page can keep its content within 1200 pixels. 0 keeps the content full width, which is how **Keep Phone values** turns the column off for one class. Phone designs are not scaled up or reflowed. Smart pins apply to every app, relative to the column.
10. **Adapted fields are marked too.** Inspector sections that adaptation changes in this class show a hollow marker, "Adapted for Phone". Overridden sections keep the filled marker. The page inspector has the **Adapt automatically** switch.

## Design

### Kernel

- `adaptDocument(document, size, base)` (`packages/kernel/src/adapt.ts`) applies decisions 3 to 6 to each base node, given its parent. `resolveDocument` adapts first and then applies overrides, and adapts nothing for a page with `adapt: false`.
- Version 7 adds `adapt?: boolean` to the document. Versions 4 to 6 convert unchanged.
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
2. **Kernel adaptation.** Version 7, `adaptDocument`, the new resolution order, and overrides compared against adapted values. Unit tests cover every rule and the switch.
3. **Web translator.** Renderer version 9, token and text-style scaling, and the viewport rule. Snapshot tests per class, and a byte-identical test for pages with the switch off.
4. **Studio.** Adapted markers, the page switch, and browser tests: a desktop page with a centered hero, a three-column row and a free section, checked on Tablet and Phone in Studio and on the published site.

## Status

Step 1 is implemented for horizontal pins: `positionAt` and `addElement` in `apps/studio/src/routes/_studio/projects/-utils/layers.ts` infer them through `inferredHorizontalPin`, and aligning an element to its parent's center pins it there. A new element is pinned when its parent has a known width, such as the page's frame; otherwise its first move pins it. Vertical pins stay as placed for now: a page's height follows its content, so pinning to the bottom or center would move elements as content is added.

Steps 2 to 4 are implemented together. `adaptDocument` applies decisions 3 to 6 to element values, and `resolveDocument` adapts before applying overrides. Page documents are version 7, with an optional `adapt`. Renderer version 9 gives every adapting page per-class rules and `width=device-width`; a version 3 page with `adapt: false` still renders its recorded snapshot. In Studio, `editInSizeClass` compares against the adapted values, so keeping a row horizontal on phones is an override and Reset goes back to the automatic value. Inspector sections show a hollow "adapted for" marker with **Keep Desktop values** next to the filled override marker. The page inspector has **Adapt automatically**, and drafts from older tabs are read as version 7.

Spacing tokens and theme text styles shrink too: `adaptTheme` applies the same scales and minimums to the theme's values, renderer version 10 draws each class of an adapting page with its adapted theme, and Studio draws Tablet and Phone with it. Elements keep their token references, so a token's value per class comes from the theme rather than from overrides.

Decision 9 is implemented: `adaptDocument` gives a phone-first page's root a 640 pixel content width in wider classes unless it sets its own, renderer version 11 draws the column, and the Layout section has **Content width** for the page. Studio measures the page by its column, so alignment and smart pins work within it.

## Risks

- **Existing pages change on their next publish.** Most should improve. An owner who wants the old behavior turns the page's switch off. The release history keeps what was live.
- **Free designs adapt less.** Pages built with free placement only fit the screen and follow their pins. Owners get more by using stacks, which new pages already start as, or by overriding on Tablet and Phone.
