import type { PageDocument, PageLength } from '@texivora/kernel';

export function cssLength(length: PageLength) {
  return `${length.value}${length.unit}`;
}

export function lengthPixels(length: PageLength, parent: number) {
  const viewport =
    typeof window === 'undefined'
      ? { innerWidth: 1200, innerHeight: 800 }
      : window;

  return (
    length.value *
    (length.unit === '%'
      ? parent / 100
      : length.unit === 'rem' || length.unit === 'em'
        ? 16
        : length.unit === 'vw'
          ? viewport.innerWidth / 100
          : length.unit === 'vh'
            ? viewport.innerHeight / 100
            : 1)
  );
}

export function contentHeight(document: PageDocument, rootId: string) {
  const root = document.nodes.find((node) => node.id === rootId)!;
  const base = lengthPixels(root.height, 800);

  if (root.type !== 'rectangle' || root.sizing !== 'content') {
    return base;
  }

  function bottom(parentId: string, height: number): number {
    const parent = document.nodes.find((node) => node.id === parentId)!;
    const children = document.nodes.filter(
      (node) => node.parentId === parentId,
    );
    const padding =
      parent.type === 'rectangle' ? lengthPixels(parent.padding, height) : 0;

    if (parent.type === 'rectangle' && parent.layout === 'vertical') {
      return Math.max(
        height,
        padding * 2 +
          children.reduce(
            (sum, node) =>
              sum + bottom(node.id, lengthPixels(node.height, height)),
            0,
          ) +
          Math.max(0, children.length - 1) * lengthPixels(parent.gap, height),
      );
    }

    return Math.max(
      height,
      ...children.map(
        (node) =>
          node.y + bottom(node.id, lengthPixels(node.height, height)) + padding,
      ),
    );
  }

  return Math.min(110000, bottom(rootId, base));
}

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
