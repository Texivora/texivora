import {
  isTokenRef,
  missingTokens,
  type NodeOverride,
  type PageAppearance,
  type PageDocument,
  type PageNode,
  type ProjectTheme,
  typography,
} from '@texivora/kernel';
import { compactOverride } from './size-overrides';

/** An element as saved, with its size classes and states. */
export type SavedElement = {
  /** The page or component design the element is saved in. */
  document: PageDocument;
  node: PageNode;
  onChange: (node: PageNode) => void;
};

type TypographyField =
  | 'fontFamily'
  | 'fontSize'
  | 'fontWeight'
  | 'lineHeight'
  | 'letterSpacing';

/** The theme tokens an element refers to that the theme does not have. */
export function missingNodeTokens(
  document: PageDocument,
  node: PageNode,
  theme: ProjectTheme | undefined,
) {
  return missingTokens({ ...document, nodes: [node] }, theme);
}

/**
 * How an element's tokens stand against the saved theme, which publishing
 * uses, and the theme on show, which may be an unsaved draft. `gone` are in
 * neither, so the site cannot be published; `unsaved` are only in the draft,
 * so the theme must be saved first; `deleted` are only in the saved theme,
 * so the draft cannot be saved while the page uses them.
 */
export function tokenStatus(
  document: PageDocument,
  node: PageNode,
  saved: ProjectTheme,
  shown: ProjectTheme,
) {
  const notSaved = missingNodeTokens(document, node, saved);
  const notShown = missingNodeTokens(document, node, shown);

  return {
    gone: notSaved.filter((token) => notShown.includes(token)),
    unsaved: notSaved.filter((token) => !notShown.includes(token)),
    deleted: notShown.filter((token) => !notSaved.includes(token)),
  };
}

/**
 * Changes a typography field. A bound text style detaches first: its
 * values become the element's own, then the change applies, as editing a
 * field of a style does (decision 4).
 */
export function changeTypography(
  appearance: PageAppearance | undefined,
  theme: ProjectTheme | undefined,
  change: Pick<PageAppearance, TypographyField>,
): PageAppearance {
  const { textStyle, ...rest } = appearance ?? {};

  if (!textStyle) {
    return { ...rest, ...change };
  }

  const style = typography(appearance, theme);
  const own = Object.fromEntries(
    Object.entries(style).filter(([, value]) => value !== undefined),
  );

  return { ...rest, ...own, ...change };
}

/** Whether a value refers to one of the given tokens. */
function refersTo(value: unknown, tokens: string[]) {
  return isTokenRef(value) && tokens.includes(value.token);
}

/** Fields without the ones that refer to the given tokens. */
function withoutTokens<Fields extends object>(
  fields: Fields,
  tokens: string[],
) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => !refersTo(value, tokens)),
  ) as Fields;
}

function detachAppearance(
  { hover, ...look }: PageAppearance,
  tokens: string[],
): PageAppearance {
  const keptHover = withoutTokens(hover ?? {}, tokens);

  // An empty hover design would still hide the one it falls back to.
  return {
    ...withoutTokens(look, tokens),
    ...(Object.keys(keptHover).length > 0 && { hover: keptHover }),
  };
}

/** What a size class or state changes, falling back to the element's own. */
function detachOverrides<Override extends NodeOverride>(
  overrides: Record<string, Override | undefined>,
  tokens: string[],
) {
  return Object.fromEntries(
    Object.entries(overrides).flatMap(([id, override]) => {
      const { appearance, layout, ...rest } = override ?? {};
      const { padding, ...spacing } = layout ?? {};
      const kept = compactOverride({
        ...rest,
        ...(appearance && { appearance: detachAppearance(appearance, tokens) }),
        ...(layout && {
          layout: {
            ...withoutTokens(spacing, tokens),
            ...(padding && { padding: withoutTokens(padding, tokens) }),
          },
        }),
      });

      return kept ? [[id, kept]] : [];
    }),
  );
}

/**
 * Replaces every reference to the given tokens: appearance fields go back to
 * their defaults, and spacing becomes zero. Size classes and states go back
 * to the element's own values.
 */
export function detachTokens(node: PageNode, tokens: string[]): PageNode {
  const detached = {
    ...node,
    appearance: detachAppearance(node.appearance ?? {}, tokens),
    ...(node.overrides && {
      overrides: detachOverrides(node.overrides, tokens),
    }),
    ...(node.stateOverrides && {
      stateOverrides: detachOverrides(node.stateOverrides, tokens),
    }),
  };

  if (detached.type !== 'rectangle') {
    return detached;
  }

  const { layout } = detached;
  const padding = Object.fromEntries(
    Object.entries(layout.padding).map(([side, value]) => [
      side,
      refersTo(value, tokens) ? 0 : value,
    ]),
  ) as typeof layout.padding;

  return {
    ...detached,
    layout: {
      ...layout,
      gap: refersTo(layout.gap, tokens) ? 0 : layout.gap,
      padding,
    },
  };
}
