export function drawBox(
  start: { x: number; y: number },
  end: { x: number; y: number },
  square: boolean,
) {
  const width = Math.max(4, Math.abs(end.x - start.x));
  const height = Math.max(4, Math.abs(end.y - start.y));
  const size = Math.max(width, height);
  const w = Math.min(10000, square ? size : width);
  const h = Math.min(10000, square ? size : height);

  return {
    x: Math.max(0, end.x < start.x ? start.x - w : start.x),
    y: Math.max(0, end.y < start.y ? start.y - h : start.y),
    width: w,
    height: h,
  };
}

export function resizeBox(
  box: { x: number; y: number; width: number; height: number },
  dx: number,
  dy: number,
  handle: string,
  square: boolean,
) {
  const width = Math.max(
    4,
    Math.min(
      10000,
      box.width + (handle.includes('w') ? -dx : handle.includes('e') ? dx : 0),
    ),
  );
  const height = Math.max(
    4,
    Math.min(
      10000,
      box.height + (handle.includes('n') ? -dy : handle.includes('s') ? dy : 0),
    ),
  );
  const w = square ? Math.max(width, height) : width;
  const h = square ? w : height;

  return {
    x: Math.max(0, box.x + (handle.includes('w') ? box.width - w : 0)),
    y: Math.max(0, box.y + (handle.includes('n') ? box.height - h : 0)),
    width: w,
    height: h,
  };
}

export function roundCoordinate(value: number) {
  return Math.round(value * 100) / 100;
}

export function constrainMovement(
  bounds: { left: number; top: number; right: number; bottom: number },
  nodes: { left: number; top: number; width: number; height: number }[],
  offset: { x: number; y: number },
) {
  const left = Math.min(...nodes.map((node) => node.left));
  const top = Math.min(...nodes.map((node) => node.top));
  const right = Math.max(...nodes.map((node) => node.left + node.width));
  const bottom = Math.max(...nodes.map((node) => node.top + node.height));
  const minX = bounds.left - left;
  const maxX = bounds.right - right;
  const minY = bounds.top - top;
  const maxY = bounds.bottom - bottom;

  return {
    x: minX <= maxX ? Math.max(minX, Math.min(maxX, offset.x)) : 0,
    y: minY <= maxY ? Math.max(minY, Math.min(maxY, offset.y)) : 0,
  };
}

export function snapMovement(
  bounds: { left: number; top: number; right: number; bottom: number },
  nodes: { left: number; top: number; width: number; height: number }[],
  targets: { left: number; top: number; width: number; height: number }[],
  offset: { x: number; y: number },
  threshold = 6,
) {
  const constrained = constrainMovement(bounds, nodes, offset);
  const left = Math.min(...nodes.map((node) => node.left));
  const top = Math.min(...nodes.map((node) => node.top));
  const right = Math.max(...nodes.map((node) => node.left + node.width));
  const bottom = Math.max(...nodes.map((node) => node.top + node.height));
  const guides: {
    x?: number;
    y?: number;
    spacingX?: number;
    spacingY?: number;
  } = {};
  let dx = threshold + 1;
  let dy = threshold + 1;

  for (const target of targets) {
    for (const x of [
      target.left,
      target.left + target.width / 2,
      target.left + target.width,
    ]) {
      for (const edge of [left, (left + right) / 2, right]) {
        const distance = x - edge - constrained.x;

        if (Math.abs(distance) < Math.abs(dx)) {
          dx = distance;
          guides.x = x;
        }
      }
    }

    for (const y of [
      target.top,
      target.top + target.height / 2,
      target.top + target.height,
    ]) {
      for (const edge of [top, (top + bottom) / 2, bottom]) {
        const distance = y - edge - constrained.y;

        if (Math.abs(distance) < Math.abs(dy)) {
          dy = distance;
          guides.y = y;
        }
      }
    }
  }

  for (const first of targets) {
    for (const second of targets) {
      const gapX = second.left - first.left - first.width;
      const gapY = second.top - first.top - first.height;

      if (
        gapX >= 0 &&
        [first, second].every(
          (target) =>
            top + constrained.y < target.top + target.height &&
            bottom + constrained.y > target.top,
        )
      ) {
        const candidates = [
          { x: second.left + second.width + gapX, gap: gapX },
          { x: first.left - (right - left) - gapX, gap: gapX },
          ...(gapX >= right - left
            ? [
                {
                  x: first.left + first.width + (gapX - right + left) / 2,
                  gap: (gapX - right + left) / 2,
                },
              ]
            : []),
        ];

        for (const candidate of candidates) {
          const distance = candidate.x - left - constrained.x;

          if (Math.abs(distance) < Math.abs(dx)) {
            dx = distance;
            guides.x = candidate.x;
            guides.spacingX = candidate.gap;
          }
        }
      }

      if (
        gapY >= 0 &&
        [first, second].every(
          (target) =>
            left + constrained.x < target.left + target.width &&
            right + constrained.x > target.left,
        )
      ) {
        const candidates = [
          { y: second.top + second.height + gapY, gap: gapY },
          { y: first.top - (bottom - top) - gapY, gap: gapY },
          ...(gapY >= bottom - top
            ? [
                {
                  y: first.top + first.height + (gapY - bottom + top) / 2,
                  gap: (gapY - bottom + top) / 2,
                },
              ]
            : []),
        ];

        for (const candidate of candidates) {
          const distance = candidate.y - top - constrained.y;

          if (Math.abs(distance) < Math.abs(dy)) {
            dy = distance;
            guides.y = candidate.y;
            guides.spacingY = candidate.gap;
          }
        }
      }
    }
  }

  if (Math.abs(dx) > threshold) {
    delete guides.x;
    delete guides.spacingX;
    dx = 0;
  }

  if (Math.abs(dy) > threshold) {
    delete guides.y;
    delete guides.spacingY;
    dy = 0;
  }

  return {
    ...constrainMovement(bounds, nodes, {
      x: constrained.x + dx,
      y: constrained.y + dy,
    }),
    guides,
  };
}

export type ScreenBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};
export type StackDirection = 'vertical' | 'horizontal';

/**
 * The rows of a stack's flowing children, in order. A vertical stack and a
 * horizontal stack that doesn't wrap have one; a wrapping horizontal stack
 * starts a row wherever a child no longer overlaps the row's height.
 */
function stackRows(direction: StackDirection, boxes: ScreenBox[]) {
  if (direction === 'vertical') {
    return [boxes.map((box, index) => ({ box, index }))];
  }

  const rows: { box: ScreenBox; index: number }[][] = [];

  boxes.forEach((box, index) => {
    const row = rows.at(-1);
    const last = row?.at(-1)?.box;

    if (
      row &&
      last &&
      box.left >= last.left &&
      box.top < last.top + last.height &&
      box.top + box.height > last.top
    ) {
      row.push({ box, index });
    } else {
      rows.push([{ box, index }]);
    }
  });

  return rows;
}

/**
 * Where a drop at the pointer goes among a stack's flowing children: the
 * number of children before it. In a wrapping stack, the nearest row is
 * chosen first.
 */
export function insertionIndex(
  direction: StackDirection,
  boxes: ScreenBox[],
  pointer: { x: number; y: number },
) {
  if (direction === 'vertical') {
    return boxes.filter((box) => box.top + box.height / 2 < pointer.y).length;
  }

  const rows = stackRows(direction, boxes);
  const row = rows.reduce<(typeof rows)[number] | undefined>(
    (nearest, candidate) => {
      if (!nearest) {
        return candidate;
      }

      function distance(items: typeof candidate) {
        const top = Math.min(...items.map((item) => item.box.top));
        const bottom = Math.max(
          ...items.map((item) => item.box.top + item.box.height),
        );

        return pointer.y < top
          ? top - pointer.y
          : pointer.y > bottom
            ? pointer.y - bottom
            : 0;
      }

      return distance(candidate) < distance(nearest) ? candidate : nearest;
    },
    undefined,
  );

  if (!row) {
    return 0;
  }

  return (
    row[0]!.index +
    row.filter((item) => item.box.left + item.box.width / 2 < pointer.x).length
  );
}

/**
 * The line that shows where a drop goes, in screen pixels: across the stack
 * before the child at `index`, or after the last child. An empty stack shows
 * it at the start of its content box.
 */
export function insertionLine(
  direction: StackDirection,
  boxes: ScreenBox[],
  index: number,
  content: ScreenBox,
  pointer: { x: number; y: number },
): ScreenBox {
  const thickness = 2;
  const before = boxes[index];
  const after = boxes[index - 1];

  if (direction === 'vertical') {
    const y = before
      ? before.top
      : after
        ? after.top + after.height
        : content.top;

    return {
      left: content.left,
      top: y - thickness / 2,
      width: content.width,
      height: thickness,
    };
  }

  // Between two rows of a wrapping stack, the line goes on the row nearer
  // the pointer: after the last child of one, or before the first of the next.
  function distance(box: ScreenBox) {
    return Math.abs(pointer.y - (box.top + box.height / 2));
  }

  const ending =
    after &&
    (!before ||
      (before.left < after.left && distance(after) < distance(before)));
  const beside = ending ? after : before;
  const x = ending
    ? after.left + after.width
    : before
      ? before.left
      : content.left;

  return {
    left: x - thickness / 2,
    top: beside ? beside.top : content.top,
    width: thickness,
    height: beside ? beside.height : content.height,
  };
}

/**
 * Whether the pointer is in the band along an element's edges, in its parent
 * stack's direction, where a drop goes beside the element rather than into it.
 */
export function inEdgeBand(
  direction: StackDirection,
  box: ScreenBox,
  pointer: { x: number; y: number },
  band = 8,
) {
  const [start, size, at] =
    direction === 'vertical'
      ? [box.top, box.height, pointer.y]
      : [box.left, box.width, pointer.x];
  // Small elements keep a middle part that still takes drops.
  const width = Math.min(band, size / 4);

  return at < start + width || at > start + size - width;
}

function hasArea(box: ScreenBox) {
  return box.width > 0 && box.height > 0;
}

/**
 * The spaces between a stack's flowing children, which the spacing overlay
 * shades: between neighbours in a row, and between the rows of a wrapping
 * stack. A vertical stack's gaps span its content's width, like the rows of
 * a wrapping one.
 */
export function gapAreas(
  direction: StackDirection,
  boxes: ScreenBox[],
  content: ScreenBox,
) {
  const areas: ScreenBox[] = [];

  if (direction === 'vertical') {
    boxes.slice(1).forEach((box, index) => {
      const previous = boxes[index]!;
      const top = previous.top + previous.height;
      areas.push({
        left: content.left,
        top,
        width: content.width,
        height: box.top - top,
      });
    });

    return areas.filter(hasArea);
  }

  const rows = stackRows(direction, boxes);

  rows.forEach((row, rowIndex) => {
    const top = Math.min(...row.map(({ box }) => box.top));
    const bottom = Math.max(...row.map(({ box }) => box.top + box.height));

    row.slice(1).forEach(({ box }, index) => {
      const previous = row[index]!.box;
      const left = previous.left + previous.width;
      areas.push({ left, top, width: box.left - left, height: bottom - top });
    });

    const next = rows[rowIndex + 1];

    if (next) {
      const nextTop = Math.min(...next.map(({ box }) => box.top));
      areas.push({
        left: content.left,
        top: bottom,
        width: content.width,
        height: nextTop - bottom,
      });
    }
  });

  return areas.filter(hasArea);
}
