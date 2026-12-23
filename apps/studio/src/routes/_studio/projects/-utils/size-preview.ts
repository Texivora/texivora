import {
  type BaseSizeClass,
  type Component,
  expandCopies,
  type PageDocument,
  type ProjectTheme,
  resolveDocument,
  resolveNode,
  type SizeClass,
  sizeClasses,
  sizeClassForWidth,
} from '@texivora/kernel';

/** The width each size class previews at when the page's frame is not in it. */
export const previewWidths = {
  compact: 393,
  medium: 834,
  expanded: 1280,
} as const satisfies Record<SizeClass, number>;

/**
 * The window a preview shows a size class in, and how far it scales down to
 * fit its pane. Desktop is as wide as the pane, as the published page is as
 * wide as its window, but never so narrow that it would be a tablet.
 */
export function previewWindow(
  size: SizeClass,
  pane: { width: number; height: number },
) {
  const width =
    size === 'expanded'
      ? Math.max(pane.width, sizeClasses.expanded.min)
      : previewWidths[size];
  const scale = Math.max(
    0.05,
    Math.min(1, Math.floor((pane.width / width) * 10000) / 10000),
  );

  return { width, height: Math.floor(pane.height / scale), scale };
}

/** Size classes in plain words, as the switcher names them. */
export const sizeClassLabels = {
  compact: 'Phone',
  medium: 'Tablet',
  expanded: 'Desktop',
} as const satisfies Record<SizeClass, string>;

/**
 * A page as it looks in one size class: its overrides applied and its frame
 * at the class's width. The base keeps the frame it was designed in, and so
 * does any class the frame already falls in.
 */
export function previewDocument(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
  theme?: ProjectTheme,
): PageDocument {
  if (size === base) {
    return document;
  }

  const resolved = resolveDocument(document, size, base, theme);

  return {
    ...resolved,
    nodes: resolved.nodes.map((node) =>
      node.parentId === null &&
      node.width.mode === 'fixed' &&
      sizeClassForWidth(node.width.value) !== size
        ? { ...node, width: { ...node.width, value: previewWidths[size] } }
        : node,
    ),
  };
}

/**
 * A page with each copy drawn as its main design. The page arrives already
 * in the size class shown, so only what the copies add is resolved to it.
 */
export function sizedCopies(
  document: PageDocument,
  components: readonly Component[],
  size: SizeClass,
  base: BaseSizeClass,
): PageDocument {
  const expanded = expandCopies(document, components);
  const own = new Map(document.nodes.map((node) => [node.id, node.type]));

  return {
    ...expanded,
    nodes: expanded.nodes.map((node) =>
      own.has(node.id) && own.get(node.id) !== 'component'
        ? node
        : resolveNode(node, size, base),
    ),
  };
}
