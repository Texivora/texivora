# Auto-layout editing plan

This plan details slice 2 of the [platform-neutral documents plan](platform-neutral-documents.md): editing stacks on the canvas and in the inspector. Version 4 already stores everything this slice needs, and the web translator already renders it. The gap is the editor, which still treats free placement as the normal case.

## Where the editor is today

Already in place:
- Version 4 stores stack direction, gap, padding per side, `align`, `justify` and `wrap`, sizing modes (fixed, percent, fill, hug) with limits, and absolute positions with Figma-style pins. The page renderer outputs all of them.
- The inspector sets a rectangle's direction (free, vertical, horizontal), its gap and one padding value for all sides, each element's width and height modes, and, for placed elements, X, Y and pins.
- Changing direction to free keeps each child where it was drawn. Changing to a stack removes the children's positions.
- Drawing inside a stack adds a flowing child with a fixed size.
- The Layers list reorders elements and moves them between containers.

The gaps:
1. **Dropping onto a stack on the canvas turns it into a free container.** Both drop handlers call `freePlacementNodes`, which rewrites the stack as `free` and gives every child a position. Moving one element into a card destroys the card's layout.
2. **No way to reorder in a stack on the canvas.** Order is only changeable in Layers or with the move commands.
3. **No inspector controls for `align`, `justify`, `wrap` or padding per side**, although the format stores them.
4. **A stack's children can't be taken out of flow** from the inspector, so a badge can't be pinned to a card's corner unless the whole card is free.
5. **Free to stack keeps document order.** Document order is stacking order, so a converted container lists its children in the order they were drawn rather than where they sit.
6. **New elements in a stack get the sizes meant for free placement**, such as 240 by 64 for text, instead of filling the stack's width.
7. **New pages start as a free container**, in `createPageDocument` and in the database trigger that creates each project's Home page.
8. **Resizing turns fill and hug into fixed on both axes.** `resized()` in `canvas/gestures.ts` makes any fill or hug size fixed, including on the axis the handle didn't move, so widening a text element stops its height hugging.

## Decisions

Confirmed on 2026-12-13.

1. **A drop never changes a container's layout.** Changing direction stays an explicit inspector action. `freePlacementNodes` remains only for that action.
2. **Dropping into a stack inserts at a position.** An insertion line shows where. The element loses any position and keeps its sizing modes.
3. **The drop target is the deepest rectangle under the pointer**, except within 8 screen pixels of a rectangle's edge along its parent's direction, which inserts beside it in its parent instead. This lets you drop into a card or between two cards without a modifier key. A rectangle with no children takes the drop inside.
4. **Dropping into a free container places the element at the pointer**, as today. Fill sizes become fixed at their measured size, because a free parent has no space to share. Hug still applies there: text and containers with children keep fitting their content.
5. **Taking an element out of flow is an inspector switch**, "Absolute position", shown for children of stacks. It gives the element a position at its current place, pinned top left. Its siblings close the gap. Turning it off returns it to the flow at its place in document order. An absolute child of a stack moves and snaps like an element in a free container.
6. **Free to stack orders the children by where they sit**: top to bottom for vertical, left to right for horizontal, ties broken by the other axis. Stack to free is unchanged.
7. **New elements fit their parent.** In a vertical stack, rectangles and text fill the width; rectangles are 160 high, and text hugs its height. In a horizontal stack, rectangles are 160 wide and fill the height; text hugs both. Circles stay 160 by 160. Drawing in a stack inserts at the position nearest where the drag started, not at the end.
8. **New pages start as a vertical stack** that stretches its children, with no gap or padding. Converted pages are not changed. A centred content column with a maximum width is left to templates, since pages now use device frames rather than a fixed column.
9. **Resizing changes only the axis that moved.** A handle that moves one edge sets that axis to fixed and leaves the other axis's mode alone.
10. **Keyboard reordering in stacks.** For a flowing child, the arrow keys along its parent's direction move it one place, and the arrow keys across it do nothing. Studio has no arrow-key nudging yet, so elsewhere the arrow keys do nothing. Only keys pressed on the canvas count, so inspector controls keep their arrow keys.

## Design

### Canvas

**Dragging within and into stacks.**
- While dragging over a stack, the editor measures the stack's flowing children and finds the gap nearest the pointer along the stack's direction. In a wrapping stack, it picks the nearest row first.
- A 2-pixel line in the selection colour is drawn across that gap, and the stack is outlined.
- On drop, the selected elements are inserted at that place in document order, in their current relative order, as one change with one undo step.
- Moving within the same stack only reorders: sizes don't change.

**Leaving a stack.** Dropping a flowing child into a free container measures it and places it there, per decision 4. Dropping on a stack's background, away from any gap, adds the element at the end of the stack.

**Snapping.**
- Insertion replaces snapping for flowing children. Edge and centre guides would mislead, because the stack decides the final place.
- Absolute children of stacks snap to the stack's edges, its centre lines and their siblings, as free elements snap today.
- Free elements also snap to the edges of stack children, which are already in the measured targets.

**Spacing overlay.** With a stack selected, its padding and gaps are shaded on hover, as Figma does. Dragging them to change values comes later; the inspector edits them in this slice.

### Inspector

The Layout section for a rectangle:

| Control          | Shown for         | Values                                                                                                                                                                                         |
| ---------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direction        | every rectangle   | Free, Vertical, Horizontal (existing)                                                                                                                                                          |
| Alignment        | stacks            | A 3 by 3 grid laid out as Figma does: rows are top, middle and bottom, and columns are left, centre and right, whatever the direction. It sets `justify` along the stack and `align` across it |
| Distribute       | stacks            | Packed or Space between (`justify: space-between`); the grid then sets only `align`                                                                                                            |
| Stretch children | stacks            | sets `align: stretch`                                                                                                                                                                          |
| Gap              | stacks            | number (existing)                                                                                                                                                                              |
| Padding          | stacks            | one value, or one per side                                                                                                                                                                     |
| Wrap             | horizontal stacks | on or off                                                                                                                                                                                      |

Free containers show only direction. Absolutely placed children ignore padding, so it has no visible effect there.

Sizing changes:
- **Fill** is offered only for children of stacks.
- **Hug** is offered only for stacks and text.
- If a parent changes so an element's mode no longer applies, the element keeps its measured size as fixed.

The Position section gains the **Absolute position** switch for children of stacks (decision 5). Its X, Y and pin controls appear when it is on, as they do for free children now.

### Kernel and storage

The kernel's page schema doesn't change.
- `createPageDocument` returns the vertical root.
- Moving, inserting and ordering helpers live in Studio's `-utils/layers.ts`, beside `reorderLayer`, and are covered by unit tests.

The server creates Home pages in two places, which must agree:
- `part.add` uses `createPageDocument`, so it changes automatically.
- The `project_starter_page` trigger stores its own JSON, so a new D1 migration rewrites it, as migration `0014` did for the Desktop frame.

The migration is drafted outside `d1-migrations` until it's final, because the dev server applies new migration files as soon as they appear. It changes only the trigger, so existing pages and releases are untouched.

## Delivery

One stacked branch with several commits, in this order:

1. Stop drops from freeing stacks, and insert into stacks with the insertion line (decisions 1–4). This fixes the data-losing behaviour first.
2. Inspector layout controls: alignment, distribute, stretch, padding per side and wrap, the sizing modes offered per parent, and resizing only the axis that moved (decision 9).
3. Absolute position for children of stacks, and its snapping.
4. Free to stack ordering, sizes for new elements and inserting where drawn.
5. Keyboard reordering.
6. New pages as vertical stacks: `createPageDocument`, the trigger migration, and the changeset.
7. The spacing overlay.

Tests:
- Unit tests for inserting, ordering and converting.
- Browser tests for:
  - reordering by drag;
  - moving a card into another stack and back to a free container without either container changing;
  - the alignment grid changing the rendered page;
  - an absolute badge staying pinned when its card resizes;
  - a new page starting as a stack.
- A renderer test confirms a page edited this way publishes the same layout Studio shows.

## Status

Implemented on 2026-12-13, in the order above, and recorded in the [decision register](../docs/decisions.md). Dragging padding and gaps on the canvas is still to come; the inspector edits them.

## Risks

- **Drop target confusion:** nested stacks make "into or beside" ambiguous. The edge band and the outline of the receiving container are the guard, and the browser tests cover nested cards.
- **Older pages:** converted version 3 pages are free all the way down, so none of this changes them until their owner switches a container to a stack.
