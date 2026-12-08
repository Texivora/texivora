import type { PageLength } from '@texivora/kernel';

export function cssLength(length: PageLength) {
  return `${length.value}${length.unit}`;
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
