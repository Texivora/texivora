import type { PageDocument, PageNode } from '@texivora/kernel';
import {
  contentHeight,
  cssLength,
  designViewport,
  type Viewport,
} from './length';

export type Box = { x: number; y: number; width: number; height: number };

/**
 * The CSS for one element, shared by Studio and published pages so both lay
 * out and style a document identically. Property names follow the DOM style
 * object, so React can use the result directly.
 */
export function nodeStyle(
  document: PageDocument,
  node: PageNode,
  options: { box?: Box | null; viewport?: Viewport } = {},
) {
  const { box, viewport = designViewport } = options;
  const isRoot = node.parentId === null;
  const parent = document.nodes.find((item) => item.id === node.parentId);
  const isFree = parent?.type === 'rectangle' && parent.layout === 'free';
  const position: 'relative' | 'absolute' =
    !isRoot && isFree ? 'absolute' : 'relative';
  const isHeading = node.type === 'text' && node.variant === 'heading';

  return {
    position,
    flexShrink: 0,
    left: isFree ? (box?.x ?? node.x) : undefined,
    top: isFree ? (box?.y ?? node.y) : undefined,
    width: box
      ? `${box.width}px`
      : isRoot && node.width.unit === '%'
        ? `${12 * node.width.value}px`
        : cssLength(node.width),
    height:
      isRoot && node.type === 'rectangle' && node.sizing === 'content'
        ? `${contentHeight(document, node.id, viewport)}px`
        : box
          ? `${box.height}px`
          : isRoot && node.height.unit === '%'
            ? `${8 * node.height.value}px`
            : cssLength(node.height),
    backgroundColor: node.appearance?.fill,
    color: node.appearance?.color,
    borderColor: node.appearance?.borderColor,
    borderWidth: node.appearance?.borderWidth,
    borderStyle: node.appearance?.borderWidth ? 'solid' : undefined,
    borderRadius: node.type === 'circle' ? undefined : node.appearance?.radius,
    opacity: node.appearance?.opacity,
    fontFamily: node.appearance?.fontFamily,
    fontSize: node.appearance?.fontSize ?? (isHeading ? 32 : undefined),
    fontWeight: node.appearance?.fontWeight ?? (isHeading ? 600 : undefined),
    lineHeight: node.appearance?.lineHeight,
    textAlign: node.appearance?.textAlign,
  };
}

/** The CSS for a rectangle's children container, which applies its layout. */
export function childrenStyle(node: Extract<PageNode, { type: 'rectangle' }>) {
  const flexDirection: 'column' | 'row' | undefined =
    node.layout === 'vertical'
      ? 'column'
      : node.layout === 'horizontal'
        ? 'row'
        : undefined;

  return {
    position: 'relative' as const,
    width: '100%',
    height: '100%',
    display: node.layout === 'free' ? undefined : 'flex',
    flexDirection,
    gap: cssLength(node.gap),
    padding: cssLength(node.padding),
  };
}

/** The section anchor a layer name answers to, as used by `#section` links. */
export function sectionId(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
