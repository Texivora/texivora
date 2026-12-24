import {
  adaptDocument,
  type BaseSizeClass,
  cascadesFrom,
  clearedValue,
  type NodeOverride,
  type PageAppearance,
  type PageDocument,
  type PageNode,
  type ProjectTheme,
  resolveNode,
  type SizeClass,
  sizeClassOrder,
} from '@texivora/kernel';
import { dequal } from 'dequal';
import { sizeClassLabels } from './size-preview';

/** The fields an override replaces whole. */
const wholeFields = [
  'width',
  'height',
  'position',
  'sticky',
  'rotation',
  'hidden',
] as const satisfies (keyof NodeOverride)[];

/** Every field a size class can change. The rest is the same everywhere. */
const overridableFields = [...wholeFields, 'layout', 'appearance'] as const;

type OverridableField = (typeof overridableFields)[number];
type Layout = Extract<PageNode, { type: 'rectangle' }>['layout'];
type LayoutOverride = NonNullable<NodeOverride['layout']>;
type AppearanceKey = keyof PageAppearance;

/** The parts of an element the inspector marks and resets together. */
export type OverrideGroup = 'size' | 'position' | 'layout' | 'appearance';

/** Each group's fields. Visibility has its own action. */
export const overrideGroups = {
  size: ['width', 'height'],
  position: ['position', 'sticky', 'rotation'],
  layout: ['layout'],
  appearance: ['appearance'],
} as const satisfies Record<OverrideGroup, OverridableField[]>;

/** Font fields a text style replaces while it is set. */
const textStyleFields = new Set<AppearanceKey>([
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
]);

/** The value a whole field has when it is left out. */
const wholeDefaults: Partial<Record<(typeof wholeFields)[number], unknown>> = {
  sticky: false,
  rotation: 0,
  hidden: false,
};

/** A change made in a size class, written to the page, or why it cannot be. */
export type SizeClassEdit =
  | { document: PageDocument; error?: undefined }
  | { document?: undefined; error: string };

/** Whether two values are the same, a left-out whole field as its default. */
function same(
  field: (typeof wholeFields)[number],
  left: unknown,
  right: unknown,
) {
  return dequal(left ?? wholeDefaults[field], right ?? wholeDefaults[field]);
}

/** An override without empty parts, or undefined when nothing is left. */
export function compactOverride(
  override: NodeOverride,
): NodeOverride | undefined {
  const { layout, appearance, ...rest } = override;
  const { padding, ...layoutRest } = layout ?? {};
  const nextLayout = {
    ...layoutRest,
    ...(padding && Object.keys(padding).length > 0 && { padding }),
  };
  const next = {
    ...rest,
    ...(Object.keys(nextLayout).length > 0 && { layout: nextLayout }),
    ...(appearance &&
      Object.keys(appearance).length > 0 && { appearance: appearance }),
  };

  return Object.keys(next).length > 0 ? next : undefined;
}

/** A node with one size class's override replaced. */
function withOverride(
  node: PageNode,
  size: SizeClass,
  override: NodeOverride | undefined,
): PageNode {
  const { [size]: _previous, ...others } = node.overrides ?? {};
  const overrides = override ? { ...others, [size]: override } : others;
  const { overrides: _overrides, ...own } = node;

  return (
    Object.keys(overrides).length > 0 ? { ...own, overrides } : own
  ) as PageNode;
}

/**
 * Writes a layout change as an override, field by field and padding side by
 * side. Fields the change left alone keep the override they had.
 */
export function layoutChange(
  override: LayoutOverride | undefined,
  shown: Layout,
  next: Layout,
  from: Layout,
): LayoutOverride {
  const result: Record<string, unknown> = { ...override };
  const padding: Record<string, unknown> = { ...override?.padding };

  for (const key of Object.keys(next) as (keyof Layout)[]) {
    if (key === 'padding') {
      for (const side of Object.keys(
        next.padding,
      ) as (keyof Layout['padding'])[]) {
        if (dequal(shown.padding[side], next.padding[side])) {
          continue;
        }

        if (dequal(next.padding[side], from.padding[side])) {
          delete padding[side];
        } else {
          padding[side] = next.padding[side];
        }
      }

      continue;
    }

    if (dequal(shown[key], next[key])) {
      continue;
    }

    if (dequal(next[key], from[key])) {
      delete result[key];
    } else {
      result[key] = next[key];
    }
  }

  // A row has no columns, so leaving the grid is written as none.
  if (shown.columns !== undefined && next.columns === undefined) {
    if (from.columns === undefined) {
      delete result.columns;
    } else {
      result.columns = 0;
    }
  }

  return { ...result, padding } as LayoutOverride;
}

/**
 * Writes an appearance change as an override, field by field. A cleared field
 * becomes its cleared value; one without such a value cannot be cleared in
 * only one class, unless a text style now replaces it.
 */
export function appearanceChange(
  node: PageNode,
  override: PageAppearance | undefined,
  shown: PageAppearance | undefined,
  next: PageAppearance | undefined,
  from: PageAppearance | undefined,
  scope: string,
): PageAppearance | string {
  const result: Record<string, unknown> = { ...override };
  const keys = new Set([
    ...Object.keys(shown ?? {}),
    ...Object.keys(next ?? {}),
  ]) as Set<AppearanceKey>;

  for (const key of keys) {
    if (dequal(shown?.[key], next?.[key])) {
      continue;
    }

    let value: unknown = next?.[key];

    if (value === undefined) {
      if (next?.textStyle && textStyleFields.has(key)) {
        continue;
      }

      value = clearedValue(node, key);

      if (value === undefined) {
        return `This can't be cleared ${scope} only. Choose a value instead.`;
      }
    }

    if (dequal(value, from?.[key])) {
      delete result[key];
    } else {
      result[key] = value;
    }
  }

  return result as PageAppearance;
}

/**
 * Each element as a size class shows it without the class's own override:
 * adapted to the class, with the overrides of the classes before it. An
 * override is only needed where a value differs from this.
 */
function startingPoints(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
  theme: ProjectTheme | undefined,
) {
  return new Map(
    adaptDocument(document, size, base, theme).nodes.map((node) => [
      node.id,
      resolveNode(withOverride(node, size, undefined), size, base),
    ]),
  );
}

/**
 * Writes an element's change in a size class. What an override can change
 * goes into the class's override, or leaves it once it matches what the
 * class shows without it (`from`). What it cannot, such as text, its parent
 * or its action, changes in every class.
 */
function writeNode(
  original: PageNode,
  shown: PageNode,
  next: PageNode,
  from: PageNode,
  size: SizeClass,
): PageNode | string {
  const own = Object.fromEntries(
    Object.entries(next).filter(
      ([key]) =>
        key !== 'overrides' &&
        !(overridableFields as readonly string[]).includes(key),
    ),
  );

  // Values a class can change keep the element's own, for every class.
  for (const field of overridableFields) {
    const value = (original as Record<string, unknown>)[field];

    if (value !== undefined) {
      own[field] = value;
    }
  }

  let node = { ...own, overrides: original.overrides } as PageNode;
  const override: Record<string, unknown> = { ...original.overrides?.[size] };

  // A new parent places the element anew in every class.
  if (next.parentId !== original.parentId) {
    const overrides = Object.fromEntries(
      Object.entries(original.overrides ?? {}).map(([key, value]) => {
        const { position: _position, ...rest } = value ?? {};

        return [key, rest];
      }),
    );
    const { position: _position, ...rest } = node;
    node = {
      ...rest,
      ...(next.position && { position: next.position }),
      overrides,
    } as PageNode;
    delete override.position;
  }

  for (const field of wholeFields) {
    if (
      same(field, shown[field], next[field]) ||
      (field === 'position' && next.parentId !== original.parentId)
    ) {
      continue;
    }

    // An element leaving free placement stops being placed in every class.
    if (field === 'position' && next.position === undefined) {
      const { position: _position, ...rest } = node;
      node = {
        ...rest,
        overrides: Object.fromEntries(
          Object.entries(node.overrides ?? {}).map(([key, value]) => {
            const { position: _removed, ...others } = value ?? {};

            return [key, others];
          }),
        ),
      } as PageNode;
      delete override.position;
      continue;
    }

    if (same(field, next[field], from[field])) {
      delete override[field];
    } else {
      override[field] = next[field] ?? wholeDefaults[field];
    }
  }

  if (
    next.type === 'rectangle' &&
    shown.type === 'rectangle' &&
    from.type === 'rectangle' &&
    !dequal(shown.layout, next.layout)
  ) {
    override.layout = layoutChange(
      override.layout as LayoutOverride | undefined,
      shown.layout,
      next.layout,
      from.layout,
    );
  }

  if (!dequal(shown.appearance, next.appearance)) {
    const appearance = appearanceChange(
      next,
      override.appearance as PageAppearance | undefined,
      shown.appearance,
      next.appearance,
      from.appearance,
      `on ${sizeClassLabels[size]}`,
    );

    if (typeof appearance === 'string') {
      return appearance;
    }

    override.appearance = appearance;
  }

  // Drop the classes the cleanup left empty.
  const result = withOverride(
    node,
    size,
    compactOverride(override as NodeOverride),
  );
  const overrides = Object.fromEntries(
    Object.entries(result.overrides ?? {}).flatMap(([key, value]) => {
      const kept = value && compactOverride(value);

      return kept ? [[key, kept]] : [];
    }),
  );
  const { overrides: _overrides, ...rest } = result;

  return (
    Object.keys(overrides).length > 0 ? { ...rest, overrides } : rest
  ) as PageNode;
}

/**
 * Writes a change made to a page as it looks in one size class back to the
 * page. `shown` is the page the change was made to and `next` the result.
 * In the base class the change is the page. In another, elements that are
 * new or gone are new or gone in every class, and changes to existing
 * elements become overrides for the class. `theme` is the project's theme,
 * as `shown` was drawn with it.
 */
export function editInSizeClass(
  document: PageDocument,
  shown: PageDocument,
  next: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
  theme?: ProjectTheme,
): SizeClassEdit {
  if (size === base) {
    return { document: next };
  }

  const originals = new Map(document.nodes.map((node) => [node.id, node]));
  const before = new Map(shown.nodes.map((node) => [node.id, node]));
  const starts = startingPoints(document, size, base, theme);
  const nodes: PageNode[] = [];

  for (const node of next.nodes) {
    const original = originals.get(node.id);
    const previous = before.get(node.id);

    if (!original || !previous) {
      nodes.push(node);
      continue;
    }

    const written = writeNode(
      original,
      previous,
      node,
      starts.get(node.id) ?? original,
      size,
    );

    if (typeof written === 'string') {
      return { error: written };
    }

    nodes.push(written);
  }

  return { document: { ...next, nodes } };
}

/** The groups of fields a size class overrides on an element. */
export function overriddenGroups(node: PageNode, size: SizeClass) {
  const override = node.overrides?.[size];

  return (Object.keys(overrideGroups) as OverrideGroup[]).filter((group) =>
    overrideGroups[group].some(
      (field) => override?.[field as keyof NodeOverride] !== undefined,
    ),
  );
}

/**
 * Takes a group of fields out of an element's override for one class, so
 * the class shows the values it cascades from again.
 */
export function resetOverride(
  document: PageDocument,
  id: string,
  size: SizeClass,
  group: OverrideGroup,
): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      if (node.id !== id || !node.overrides?.[size]) {
        return node;
      }

      const override: Record<string, unknown> = { ...node.overrides[size] };

      for (const field of overrideGroups[group]) {
        delete override[field];
      }

      return withOverride(
        node,
        size,
        compactOverride(override as NodeOverride),
      );
    }),
  };
}

/** Whether an element shows in a size class. */
export function isShown(node: PageNode, size: SizeClass, base: BaseSizeClass) {
  return !resolveNode(node, size, base).hidden;
}

/**
 * Hides or shows an element in one size class. In the base class this is
 * the element's own value, which the other classes start from.
 */
export function setHidden(
  document: PageDocument,
  id: string,
  hidden: boolean,
  size: SizeClass,
  base: BaseSizeClass,
): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      if (node.id !== id) {
        return node;
      }

      if (size === base) {
        const { hidden: _hidden, ...rest } = node;

        return (hidden ? { ...rest, hidden } : rest) as PageNode;
      }

      const from = resolveNode(node, cascadesFrom(size, base) ?? base, base);
      const override: Record<string, unknown> = { ...node.overrides?.[size] };

      if (!!from.hidden === hidden) {
        delete override.hidden;
      } else {
        override.hidden = hidden;
      }

      return withOverride(
        node,
        size,
        compactOverride(override as NodeOverride),
      );
    }),
  };
}

/** The other size classes an element shows in, nearest the base first. */
export function shownElsewhere(
  node: PageNode,
  size: SizeClass,
  base: BaseSizeClass,
) {
  return sizeClassOrder(base).filter(
    (other) => other !== size && isShown(node, other, base),
  );
}

/**
 * The groups of fields a size class adapts on its own for an element, so
 * the inspector can say so. Overridden groups are left to their own marker.
 */
export function adaptedGroups(
  document: PageDocument,
  id: string,
  size: SizeClass,
  base: BaseSizeClass,
  theme?: ProjectTheme,
) {
  const own = document.nodes.find((node) => node.id === id);
  const adapted = adaptDocument(document, size, base, theme).nodes.find(
    (node) => node.id === id,
  );

  if (!own || !adapted || own === adapted) {
    return [];
  }

  return (Object.keys(overrideGroups) as OverrideGroup[]).filter((group) =>
    overrideGroups[group].some(
      (field) =>
        !dequal(
          (own as Record<string, unknown>)[field],
          (adapted as Record<string, unknown>)[field],
        ),
    ),
  );
}

/**
 * Keeps an element's own values for a group of fields in one size class,
 * instead of what the class adapts them to, as an override.
 */
export function keepOwnValues(
  document: PageDocument,
  id: string,
  size: SizeClass,
  group: OverrideGroup,
): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      if (node.id !== id) {
        return node;
      }

      const override: Record<string, unknown> = { ...node.overrides?.[size] };

      for (const field of overrideGroups[group]) {
        const value = (node as Record<string, unknown>)[field];

        if (value === undefined) {
          continue;
        }

        override[field] =
          field === 'appearance' || field === 'layout'
            ? { ...(override[field] as object), ...(value as object) }
            : value;

        // An override can't remove a value, so a page without a content
        // width keeps its content full width explicitly.
        if (
          field === 'layout' &&
          node.type === 'rectangle' &&
          node.parentId === null
        ) {
          override.layout = {
            ...(override.layout as object),
            contentWidth: node.layout.contentWidth ?? 0,
          };
        }
      }

      return withOverride(
        node,
        size,
        compactOverride(override as NodeOverride),
      );
    }),
  };
}
