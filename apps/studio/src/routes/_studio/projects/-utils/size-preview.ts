import {
  type BaseSizeClass,
  type PageDocument,
  type ProjectTheme,
  resolveDocument,
  type SizeClass,
  sizeClassForWidth,
} from '@texivora/kernel';

/** The width each size class previews at when the page's frame is not in it. */
export const previewWidths = {
  compact: 393,
  medium: 834,
  expanded: 1280,
} as const satisfies Record<SizeClass, number>;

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
