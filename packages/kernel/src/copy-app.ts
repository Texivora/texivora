import { adapts, adaptTheme } from './adapt';
import { mapActions } from './node-actions';
import type { PageAppearance } from './page-appearance';
import { type PageDocument, type PageNode, withPageFrame } from './pages';
import { type AppPartKind, appFrames } from './parts';
import {
  type BaseSizeClass,
  baseSizeClass,
  type NodeOverride,
  resolveDocument,
  type SizeClass,
  sizeClassOrder,
} from './size-classes';
import {
  type ProjectTheme,
  paddingValue,
  spacingValue,
  typography,
} from './theme';

type AppearanceKey = keyof PageAppearance;
type Layout = Extract<PageNode, { type: 'rectangle' }>['layout'];
type LayoutKey = Exclude<keyof Layout, 'padding'>;

/** A stored page of an app, as copying reads it. */
export type AppPage = { id: string; document: PageDocument };

/**
 * Something a copied page could not keep exactly: an element whose look in
 * some size class an override cannot express, an element whose theme tokens
 * the new app draws at other sizes, or a link to a page that was not copied
 * with it, which is dropped.
 */
export type CopyNote = {
  nodeId: string;
  kind: 'sizeDifference' | 'themeSize' | 'droppedLink';
};

/** The fields an override replaces whole. */
const wholeFields = [
  'width',
  'height',
  'position',
  'rotation',
  'hidden',
] as const satisfies (keyof NodeOverride)[];

/** The value a whole field has when it is left out. */
const wholeDefaults: Partial<Record<(typeof wholeFields)[number], unknown>> = {
  rotation: 0,
  hidden: false,
};

/**
 * What a cleared appearance field shows, for the fields that have such a
 * value. An override cannot remove a value, only replace it.
 */
export const clearedAppearance: Partial<Record<AppearanceKey, unknown>> = {
  fill: 'transparent',
  color: 'inherit',
  borderColor: 'transparent',
  borderWidth: 0,
  radius: 0,
  opacity: 1,
  letterSpacing: 0,
  hover: {},
};

/** What a combined shape is painted with while its colors are unset. */
export const shapePaintDefaults = {
  fill: '#e2e8f0',
  borderColor: '#0f172a',
} as const satisfies Partial<Record<AppearanceKey, string>>;

/**
 * What an element shows with an appearance field cleared, or undefined when
 * the field has no such value. Combined shapes paint their own defaults.
 */
export function clearedValue(node: PageNode, field: AppearanceKey) {
  if (
    node.type === 'rectangle' &&
    node.operation !== undefined &&
    field in shapePaintDefaults
  ) {
    return shapePaintDefaults[field as keyof typeof shapePaintDefaults];
  }

  return clearedAppearance[field];
}

/** Font fields a text style replaces while it is set. */
const textStyleFields = new Set<AppearanceKey>([
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
]);

/** Whether two JSON-like values are equal, whatever their key order. */
function same(left: unknown, right: unknown): boolean {
  if (left === right) {
    return true;
  }

  if (
    typeof left !== 'object' ||
    typeof right !== 'object' ||
    left === null ||
    right === null
  ) {
    return false;
  }

  const leftKeys = Object.keys(left).filter(
    (key) => (left as Record<string, unknown>)[key] !== undefined,
  );
  const rightKeys = Object.keys(right).filter(
    (key) => (right as Record<string, unknown>)[key] !== undefined,
  );

  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key) =>
      same(
        (left as Record<string, unknown>)[key],
        (right as Record<string, unknown>)[key],
      ),
    )
  );
}

/** A layout field, a left-out content width as the full width it means. */
function layoutValue(layout: Layout, key: LayoutKey) {
  return key === 'contentWidth' ? (layout.contentWidth ?? 0) : layout[key];
}

/**
 * The override that turns how an element shows into how it should show, and
 * whether anything could not be expressed. The page's own width and height
 * are its frame, which every class replaces, so they are left alone.
 */
function overrideBetween(shown: PageNode, target: PageNode) {
  const override: Record<string, unknown> = {};
  const root = shown.parentId === null;
  let lost = false;

  for (const field of wholeFields) {
    if (root && (field === 'width' || field === 'height')) {
      continue;
    }

    const current = shown[field] ?? wholeDefaults[field];
    const wanted = target[field] ?? wholeDefaults[field];

    if (same(current, wanted)) {
      continue;
    }

    if (wanted === undefined) {
      lost = true;
    } else {
      override[field] = wanted;
    }
  }

  if (shown.type === 'rectangle' && target.type === 'rectangle') {
    const layout: Record<string, unknown> = {};
    const padding: Record<string, unknown> = {};
    const keys = new Set([
      ...Object.keys(shown.layout),
      ...Object.keys(target.layout),
    ]);

    for (const key of keys as Set<keyof Layout>) {
      if (key === 'padding') {
        for (const side of ['top', 'right', 'bottom', 'left'] as const) {
          if (!same(shown.layout.padding[side], target.layout.padding[side])) {
            padding[side] = target.layout.padding[side];
          }
        }

        continue;
      }

      const wanted = layoutValue(target.layout, key);

      if (!same(layoutValue(shown.layout, key), wanted)) {
        layout[key] = wanted;
      }
    }

    if (Object.keys(padding).length > 0) {
      layout.padding = padding;
    }

    if (Object.keys(layout).length > 0) {
      override.layout = layout;
    }
  }

  const appearance: Record<string, unknown> = {};
  const current = (shown.appearance ?? {}) as Record<string, unknown>;
  const wanted = (target.appearance ?? {}) as Record<string, unknown>;

  for (const key of new Set([
    ...Object.keys(current),
    ...Object.keys(wanted),
  ])) {
    const field = key as AppearanceKey;

    if (same(current[key], wanted[key])) {
      continue;
    }

    if (wanted[key] !== undefined) {
      appearance[key] = wanted[key];
    } else if (wanted.textStyle !== undefined && textStyleFields.has(field)) {
      // The text style sets these where it applies.
    } else if (clearedValue(target, field) !== undefined) {
      appearance[key] = clearedValue(target, field);
    } else {
      lost = true;
    }
  }

  if (Object.keys(appearance).length > 0) {
    override.appearance = appearance;
  }

  return {
    override:
      Object.keys(override).length > 0 ? (override as NodeOverride) : undefined,
    lost,
  };
}

/** The theme a page is drawn with in a class: shrunk while it adapts. */
function drawnTheme(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
  theme: ProjectTheme,
) {
  return adapts(document, size, base) ? adaptTheme(theme, size) : theme;
}

/** The sizes an element's theme tokens are drawn at, to compare two pages. */
function tokenSizes(node: PageNode, theme: ProjectTheme) {
  return {
    fontSize: node.appearance?.textStyle
      ? typography(node.appearance, theme).fontSize
      : undefined,
    ...(node.type === 'rectangle' && {
      gap: spacingValue(node.layout.gap, theme),
      padding: paddingValue(node.layout.padding, theme),
    }),
  };
}

/**
 * The elements whose theme tokens the copy draws at other sizes than the
 * original did in some class. Tokens keep their references, and the theme
 * has one value per token, so such a change cannot be carried over.
 */
function themeSizeChanges(
  original: PageDocument,
  from: BaseSizeClass,
  copy: PageDocument,
  to: BaseSizeClass,
  theme: ProjectTheme,
) {
  const changed = new Set<string>();

  for (const size of sizeClassOrder(to)) {
    const before = resolveDocument(original, size, from, theme).nodes;
    const after = resolveDocument(copy, size, to, theme).nodes;
    const beforeTheme = drawnTheme(original, size, from, theme);
    const afterTheme = drawnTheme(copy, size, to, theme);

    after.forEach((node, index) => {
      const previous = before[index];

      if (
        previous &&
        !same(tokenSizes(previous, beforeTheme), tokenSizes(node, afterTheme))
      ) {
        changed.add(node.id);
      }
    });
  }

  return changed;
}

/**
 * A page made for another base class. Its new base is how it looked in that
 * class, adaptation and overrides included, and each class further out gets
 * the overrides that keep how it looked there. A desktop page copied to a
 * phone app therefore looks the same in every class, but is edited from its
 * phone layout. With the project's `theme`, the page is resolved as it is
 * drawn, and elements whose theme tokens the new base draws at other sizes
 * are noted.
 */
export function rebasePage(
  document: PageDocument,
  from: BaseSizeClass,
  to: BaseSizeClass,
  theme?: ProjectTheme,
): { document: PageDocument; notes: CopyNote[] } {
  if (from === to) {
    return { document, notes: [] };
  }

  const order = sizeClassOrder(to);
  const notes: CopyNote[] = [];
  let next: PageDocument = {
    ...document,
    nodes: resolveDocument(document, to, from, theme).nodes.map(
      ({ overrides: _overrides, ...own }) => own as PageNode,
    ),
  };

  for (const size of order.slice(1)) {
    const target = resolveDocument(document, size, from, theme).nodes;
    const shown = resolveDocument(next, size, to, theme).nodes;

    next = {
      ...next,
      nodes: next.nodes.map((node, index) => {
        const { override, lost } = overrideBetween(
          shown[index]!,
          target[index]!,
        );

        if (
          lost &&
          !notes.some(
            (note) => note.nodeId === node.id && note.kind === 'sizeDifference',
          )
        ) {
          notes.push({ nodeId: node.id, kind: 'sizeDifference' });
        }

        return override
          ? ({
              ...node,
              overrides: { ...node.overrides, [size]: override },
            } as PageNode)
          : node;
      }),
    };
  }

  if (theme) {
    for (const nodeId of themeSizeChanges(document, from, next, to, theme)) {
      notes.push({ nodeId, kind: 'themeSize' });
    }
  }

  return { document: next, notes };
}

/**
 * An app's pages copied into a new app of another kind: each page rebased
 * for the new app's base class and drawn in its frame, with links to the
 * copied pages pointing at their copies. `pageIds` maps each original page
 * to its copy; links to pages outside it are dropped and noted. Elements
 * keep their IDs, which are unique within a page, so section links, overrides
 * and theme token references carry over as they are. Pass the project's
 * `theme` to note elements whose tokens the new app draws at other sizes.
 */
export function copyAppPages(
  pages: AppPage[],
  from: AppPartKind,
  to: AppPartKind,
  pageIds: ReadonlyMap<string, string>,
  theme?: ProjectTheme,
) {
  return pages.map((page) => {
    const rebased = rebasePage(
      page.document,
      baseSizeClass(from),
      baseSizeClass(to),
      theme,
    );
    const notes = [...rebased.notes];
    const framed =
      appFrames[from] === appFrames[to]
        ? rebased.document
        : withPageFrame(rebased.document, appFrames[to]);
    const document: PageDocument = {
      ...framed,
      nodes: framed.nodes.map((node) => {
        return mapActions(node, (action) => {
          if (action.type !== 'navigate') {
            return action;
          }

          const copy = pageIds.get(action.pageId);

          if (!copy) {
            notes.push({ nodeId: node.id, kind: 'droppedLink' });
          }

          return copy ? { ...action, pageId: copy } : undefined;
        });
      }),
    };

    return { id: pageIds.get(page.id) ?? page.id, document, notes };
  });
}
