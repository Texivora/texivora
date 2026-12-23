import { z } from 'zod';
import { adaptDocument } from './adapt';
import type { PageDocument, PageNode } from './pages';
import type { AppPartKind } from './parts';
import type { ProjectTheme } from './theme';

/**
 * The widths a page adapts to, by name rather than by pixel breakpoint, so
 * native targets can honor them too.
 */
export const sizeClass = z.enum(['compact', 'medium', 'expanded']);

export type SizeClass = z.infer<typeof sizeClass>;
/** The size class an app designs in: where its elements' own values apply. */
export type BaseSizeClass = Extract<SizeClass, 'compact' | 'expanded'>;
/** What an override can change. Everything else is the same in every class. */
export type NodeOverride = NonNullable<
  NonNullable<PageNode['overrides']>[SizeClass]
>;

/** Each size class's window widths in logical pixels, `max` excluded. */
export const sizeClasses = {
  compact: { min: 0, max: 600 },
  medium: { min: 600, max: 1024 },
  expanded: { min: 1024, max: undefined },
} as const satisfies Record<
  SizeClass,
  { min: number; max: number | undefined }
>;

/**
 * Web apps are desktop-first and mobile apps and extensions phone-first, so
 * their elements' own values are for the widest or the narrowest class.
 */
export function baseSizeClass(kind: AppPartKind): BaseSizeClass {
  return kind === 'web' ? 'expanded' : 'compact';
}

/** The size class of a window width. */
export function sizeClassForWidth(width: number): SizeClass {
  if (width < sizeClasses.compact.max) {
    return 'compact';
  }

  return width < sizeClasses.medium.max ? 'medium' : 'expanded';
}

/**
 * The size classes from the base outwards. Each class starts from the one
 * before it, as desktop-first or phone-first CSS media queries do.
 */
export function sizeClassOrder(base: BaseSizeClass): SizeClass[] {
  return base === 'expanded'
    ? ['expanded', 'medium', 'compact']
    : ['compact', 'medium', 'expanded'];
}

/** The class a size class starts from, or undefined for the base. */
export function cascadesFrom(
  size: SizeClass,
  base: BaseSizeClass,
): SizeClass | undefined {
  const order = sizeClassOrder(base);

  return order[order.indexOf(size) - 1];
}

/** An object's fields that are set, so a spread never writes undefined. */
function defined<T extends object>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => field !== undefined),
  ) as { [Key in keyof T]?: Exclude<T[Key], undefined> };
}

/**
 * One override applied to a node. Layout and appearance merge field by
 * field, padding side by side; sizes and the position are replaced whole.
 */
export function applyNodeOverride(
  node: PageNode,
  override: NodeOverride,
): PageNode {
  const { layout, appearance, ...replaced } = override;
  const next = {
    ...node,
    ...defined(replaced),
    ...(appearance && {
      appearance: { ...node.appearance, ...defined(appearance) },
    }),
  } as PageNode;

  if (next.type !== 'rectangle' || !layout) {
    return next;
  }

  const { padding, columns = next.layout.columns, ...rest } = layout;
  const { columns: _, ...own } = next.layout;

  return {
    ...next,
    layout: {
      ...own,
      ...defined(rest),
      // No columns is a row, whatever a wider class has.
      ...(columns && { columns }),
      padding: { ...next.layout.padding, ...defined(padding ?? {}) },
    },
  };
}

/**
 * A node as it is in one size class: its own values with the overrides of
 * every class from the base to this one applied in turn. The result has no
 * overrides, so it draws like any node. An override for the base class
 * itself is ignored.
 */
export function resolveNode(
  node: PageNode,
  size: SizeClass,
  base: BaseSizeClass,
): PageNode {
  const { overrides, ...own } = node;
  const order = sizeClassOrder(base);
  let resolved = own as PageNode;

  for (const step of order.slice(1, order.indexOf(size) + 1)) {
    const override = overrides?.[step];

    if (override) {
      resolved = applyNodeOverride(resolved, override);
    }
  }

  return resolved;
}

/**
 * A page as it is in one size class: adapted to the class when it is
 * narrower than the base, then with the owner's overrides applied. Pass the
 * project's `theme` wherever the page is drawn; see `adaptDocument`.
 */
export function resolveDocument(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
  theme?: ProjectTheme,
): PageDocument {
  const adapted = adaptDocument(document, size, base, theme);

  return {
    ...adapted,
    nodes: adapted.nodes.map((node) => resolveNode(node, size, base)),
  };
}
