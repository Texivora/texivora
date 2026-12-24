import {
  isTokenRef,
  missingTokens,
  type PageAppearance,
  type PageDocument,
  type PageNode,
  type ProjectTheme,
  typography,
} from '@texivora/kernel';

type TypographyField =
  | 'fontFamily'
  | 'fontSize'
  | 'fontWeight'
  | 'lineHeight'
  | 'letterSpacing';

const appearanceTokens = [
  'fill',
  'color',
  'borderColor',
  'radius',
  'textStyle',
] as const;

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

/**
 * Replaces every reference to the given tokens: appearance fields go back to
 * their defaults, and spacing becomes zero.
 */
export function detachTokens(node: PageNode, tokens: string[]): PageNode {
  const missing = (value: unknown) =>
    isTokenRef(value) && tokens.includes(value.token);
  const kept = <Look extends object>(look: Look) =>
    Object.fromEntries(
      Object.entries(look).filter(
        ([key, value]) =>
          !(appearanceTokens as readonly string[]).includes(key) ||
          !missing(value),
      ),
    ) as Look;
  const { hover, ...look } = node.appearance ?? {};
  const appearance: PageAppearance = {
    ...kept(look),
    ...(hover && { hover: kept(hover) }),
  };

  if (node.type !== 'rectangle') {
    return { ...node, appearance };
  }

  const { layout } = node;
  const padding = Object.fromEntries(
    Object.entries(layout.padding).map(([side, value]) => [
      side,
      missing(value) ? 0 : value,
    ]),
  ) as typeof layout.padding;

  return {
    ...node,
    appearance,
    layout: { ...layout, gap: missing(layout.gap) ? 0 : layout.gap, padding },
  };
}
