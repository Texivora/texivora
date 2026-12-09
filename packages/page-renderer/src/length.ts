import type { PageDocument, PageLength } from '@texivora/kernel';

export type Viewport = { width: number; height: number };

/** The design board size that root percentages and viewport units resolve against. */
export const designViewport: Viewport = { width: 1200, height: 800 };

export function cssLength(length: PageLength) {
  return `${length.value}${length.unit}`;
}

export function lengthPixels(
  length: PageLength,
  parent: number,
  viewport = designViewport,
) {
  return (
    length.value *
    (length.unit === '%'
      ? parent / 100
      : length.unit === 'rem' || length.unit === 'em'
        ? 16
        : length.unit === 'vw'
          ? viewport.width / 100
          : length.unit === 'vh'
            ? viewport.height / 100
            : 1)
  );
}

/** The height a content-sized root needs to contain every descendant. */
export function contentHeight(
  document: PageDocument,
  rootId: string,
  viewport = designViewport,
) {
  const root = document.nodes.find((node) => node.id === rootId)!;
  const base = lengthPixels(root.height, designViewport.height, viewport);

  if (root.type !== 'rectangle' || root.sizing !== 'content') {
    return base;
  }

  function bottom(parentId: string, height: number): number {
    const parent = document.nodes.find((node) => node.id === parentId)!;
    const children = document.nodes.filter(
      (node) => node.parentId === parentId,
    );
    const padding =
      parent.type === 'rectangle'
        ? lengthPixels(parent.padding, height, viewport)
        : 0;

    if (parent.type === 'rectangle' && parent.layout === 'vertical') {
      return Math.max(
        height,
        padding * 2 +
          children.reduce(
            (sum, node) =>
              sum +
              bottom(node.id, lengthPixels(node.height, height, viewport)),
            0,
          ) +
          Math.max(0, children.length - 1) *
            lengthPixels(parent.gap, height, viewport),
      );
    }

    return Math.max(
      height,
      ...children.map(
        (node) =>
          node.y +
          bottom(node.id, lengthPixels(node.height, height, viewport)) +
          padding,
      ),
    );
  }

  return Math.min(110000, bottom(rootId, base));
}
