import { clampChroma, formatHex, parse, wcagContrast } from 'culori';
import { z } from 'zod';
import { pageFontFamily } from './fonts';
import {
  type PageAppearance,
  pageColor,
  pageFontWeight,
  pageLetterSpacing,
  pageRadius,
} from './page-appearance';
import type { PageDocument, PageLayout, PageNode } from './pages';
import {
  type BaseSizeClass,
  resolveNode,
  sizeClassOrder,
} from './size-classes';
import { isTokenRef, type TokenRef, tokenId } from './tokens';

type FontWeight = z.infer<typeof pageFontWeight>;
type Oklch = { l: number; c: number; h: number };

const tokenName = z.string().trim().min(1, 'Enter a token name.').max(60);

/** What a starter token is for, so the randomizer knows how to reroll it. */
export const colorRole = z.enum([
  'background',
  'surface',
  'text',
  'mutedText',
  'primary',
  'onPrimary',
  'border',
]);
export const radiusRole = z.enum(['small', 'medium', 'large']);
export const textStyleRole = z.enum([
  'heading1',
  'heading2',
  'heading3',
  'body',
  'small',
  'button',
]);

/** A token color: a CSS hex color of 3, 4, 6 or 8 digits, or transparent. */
const tokenColor = pageColor.regex(
  /^(?:#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|transparent)$/,
);

const colorToken = z
  .object({
    id: tokenId,
    name: tokenName,
    role: colorRole.optional(),
    light: tokenColor,
    dark: tokenColor,
  })
  .strict();

const spacingToken = z
  .object({
    id: tokenId,
    name: tokenName,
    value: z.number().finite().min(0).max(10000),
  })
  .strict();

const radiusToken = z
  .object({
    id: tokenId,
    name: tokenName,
    role: radiusRole.optional(),
    value: pageRadius,
  })
  .strict();

const textStyleToken = z
  .object({
    id: tokenId,
    name: tokenName,
    role: textStyleRole.optional(),
    fontFamily: pageFontFamily,
    fontSize: z.number().min(1).max(1000),
    fontWeight: pageFontWeight,
    lineHeight: z.number().min(0.5).max(5),
    letterSpacing: pageLetterSpacing,
  })
  .strict();

const tokenKinds = ['colors', 'spacing', 'radii', 'textStyles'] as const;

type TokenKind = (typeof tokenKinds)[number];

/** How a site can look. `system` follows the visitor's device. */
export const colorScheme = z.enum(['light', 'dark', 'system']);

/**
 * A project's theme: the design tokens its pages can refer to. Colors have a
 * light and a dark value; `colorScheme` is the one a published site uses.
 */
export const projectTheme = z
  .object({
    version: z.literal(1),
    colorScheme,
    colors: z.array(colorToken).max(100),
    spacing: z.array(spacingToken).max(100),
    radii: z.array(radiusToken).max(100),
    textStyles: z.array(textStyleToken).max(100),
  })
  .strict()
  .superRefine((theme, context) => {
    const ids = tokenKinds.flatMap((kind) =>
      theme[kind].map((token) => token.id),
    );

    if (new Set(ids).size !== ids.length) {
      context.addIssue({ code: 'custom', message: 'Use unique token IDs.' });
    }

    for (const kind of tokenKinds) {
      const names = theme[kind].map((token) => token.name.toLowerCase());
      const roles = theme[kind].flatMap((token) =>
        'role' in token && token.role ? [token.role] : [],
      );

      if (new Set(names).size !== names.length) {
        context.addIssue({
          code: 'custom',
          path: [kind],
          message: 'Give each token a different name.',
        });
      }

      if (new Set(roles).size !== roles.length) {
        context.addIssue({
          code: 'custom',
          path: [kind],
          message: 'Each role belongs to one token.',
        });
      }
    }
  });

export type ProjectTheme = z.infer<typeof projectTheme>;
export type ColorScheme = z.infer<typeof colorScheme>;
/** Which of a color token's two values to use. */
export type ThemeScheme = 'light' | 'dark';
export type ThemeTokenKind = (typeof tokenKinds)[number];

/** The theme every project starts with. */
export function starterTheme(): ProjectTheme {
  return {
    version: 1,
    colorScheme: 'light',
    colors: [
      color('background', 'Background', '#ffffff', '#0b1120'),
      color('surface', 'Surface', '#f8fafc', '#111827'),
      color('text', 'Text', '#0f172a', '#f8fafc'),
      color('mutedText', 'Muted text', '#475569', '#94a3b8'),
      color('primary', 'Primary', '#4f46e5', '#818cf8'),
      color('onPrimary', 'On primary', '#ffffff', '#0b1120'),
      color('border', 'Border', '#e2e8f0', '#1e293b'),
    ],
    spacing: (
      [
        ['2xs', 4],
        ['xs', 8],
        ['sm', 12],
        ['md', 16],
        ['lg', 24],
        ['xl', 32],
        ['2xl', 48],
        ['3xl', 64],
      ] as const
    ).map(([name, value]) => ({
      id: `tok_space_${name}`,
      name: name.toUpperCase(),
      value,
    })),
    radii: [
      { id: 'tok_radius_none', name: 'None', value: 0 },
      { id: 'tok_radius_small', name: 'Small', role: 'small', value: 4 },
      { id: 'tok_radius_medium', name: 'Medium', role: 'medium', value: 8 },
      { id: 'tok_radius_large', name: 'Large', role: 'large', value: 16 },
      { id: 'tok_radius_full', name: 'Full', value: 9999 },
    ],
    textStyles: [
      text('heading1', 'Heading 1', 48, '700', 1.1, -0.5),
      text('heading2', 'Heading 2', 36, '700', 1.2, -0.25),
      text('heading3', 'Heading 3', 24, '600', 1.3, 0),
      text('body', 'Body', 16, '400', 1.5, 0),
      text('small', 'Small', 14, '400', 1.4, 0),
      text('button', 'Button', 16, '600', 1.2, 0),
    ],
  };
}

function color(
  role: z.infer<typeof colorRole>,
  name: string,
  light: string,
  dark: string,
) {
  return { id: `tok_color_${role}`, name, role, light, dark };
}

function text(
  role: z.infer<typeof textStyleRole>,
  name: string,
  fontSize: number,
  fontWeight: FontWeight,
  lineHeight: number,
  letterSpacing: number,
) {
  return {
    id: `tok_text_${role}`,
    name,
    role,
    fontFamily: 'sans-serif' as const,
    fontSize,
    fontWeight,
    lineHeight,
    letterSpacing,
  };
}

/** `base`, or `base 2`, `base 3`… when a token already has that name. */
export function uniqueTokenName(base: string, tokens: { name: string }[]) {
  const names = new Set(tokens.map((token) => token.name.toLowerCase()));
  let name = base;

  for (let suffix = 2; names.has(name.toLowerCase()); suffix += 1) {
    name = `${base} ${suffix}`;
  }

  return name;
}

/** The CSS custom property a color token is published as. */
export function colorVariable(id: string) {
  return `--tx-color-${id}`;
}

/**
 * A color as CSS: raw colors as they are, and tokens as their custom
 * property, so the page follows the theme's color scheme.
 */
export function colorStyle(value: string | TokenRef | undefined) {
  return isTokenRef(value) ? `var(${colorVariable(value.token)})` : value;
}

/** A color's value in one scheme; a missing token has none. */
export function colorValue(
  value: string | TokenRef | undefined,
  theme?: ProjectTheme,
  scheme: ThemeScheme = 'light',
) {
  if (!isTokenRef(value)) {
    return value;
  }

  return theme?.colors.find((token) => token.id === value.token)?.[scheme];
}

/** A gap or padding side in pixels; a missing token is zero. */
export function spacingValue(value: number | TokenRef, theme?: ProjectTheme) {
  if (!isTokenRef(value)) {
    return value;
  }

  return theme?.spacing.find((token) => token.id === value.token)?.value ?? 0;
}

/** A rectangle's padding in pixels, side by side. */
export function paddingValue(
  padding: PageLayout['padding'],
  theme?: ProjectTheme,
) {
  return {
    top: spacingValue(padding.top, theme),
    right: spacingValue(padding.right, theme),
    bottom: spacingValue(padding.bottom, theme),
    left: spacingValue(padding.left, theme),
  };
}

/** A corner radius in pixels; a missing token is no radius. */
export function radiusValue(
  value: number | TokenRef | undefined,
  theme?: ProjectTheme,
) {
  if (!isTokenRef(value)) {
    return value;
  }

  return theme?.radii.find((token) => token.id === value.token)?.value;
}

/**
 * The type an element is drawn with: its text style while it has one the
 * theme defines, otherwise its own font fields.
 */
export function typography(
  appearance: PageAppearance | undefined,
  theme?: ProjectTheme,
) {
  const style = appearance?.textStyle
    ? theme?.textStyles.find(
        (token) => token.id === appearance.textStyle?.token,
      )
    : undefined;

  if (style) {
    return {
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
      letterSpacing: style.letterSpacing,
    };
  }

  return {
    fontFamily: appearance?.fontFamily,
    fontSize: appearance?.fontSize,
    fontWeight: appearance?.fontWeight,
    lineHeight: appearance?.lineHeight,
    letterSpacing: appearance?.letterSpacing,
  };
}

/** The kind of token each appearance field refers to. */
const appearanceTokenKinds: Partial<Record<keyof PageAppearance, TokenKind>> = {
  fill: 'colors',
  color: 'colors',
  borderColor: 'colors',
  radius: 'radii',
  textStyle: 'textStyles',
};

/** What an element changes in every size class and state. */
function overridesOf(node: PageNode) {
  return [
    ...Object.values(node.overrides ?? {}),
    ...Object.values(node.stateOverrides ?? {}),
  ];
}

/** Every token reference in a page, with the kind of token its field takes. */
function tokenRefs(document: PageDocument) {
  const refs: { kind: TokenKind; token: string }[] = [];

  function add(kind: TokenKind | undefined, value: unknown) {
    if (kind && isTokenRef(value)) {
      refs.push({ kind, token: value.token });
    }
  }

  // An element's own values, and what every size class and state changes.
  for (const node of document.nodes) {
    const overrides = overridesOf(node);

    for (const appearance of [
      node.appearance,
      ...overrides.map((override) => override?.appearance),
    ].flatMap((item) => [item, item?.hover])) {
      for (const [field, value] of Object.entries(appearance ?? {})) {
        add(appearanceTokenKinds[field as keyof PageAppearance], value);
      }
    }

    if (node.type === 'rectangle') {
      for (const layout of [
        node.layout,
        ...overrides.map((override) => override?.layout),
      ]) {
        add('spacing', layout?.gap);

        for (const value of Object.values(layout?.padding ?? {})) {
          add('spacing', value);
        }
      }
    }
  }

  return refs;
}

/** Every token a page refers to. */
export function tokenUses(document: PageDocument) {
  return new Set(tokenRefs(document).map((ref) => ref.token));
}

/**
 * The fonts that an element names itself and is drawn in. It keeps the one it
 * had when it gets a text style, which `typography` then puts first.
 */
function ownFonts(
  node: PageNode,
  { textStyles }: Pick<ProjectTheme, 'textStyles'>,
  base: BaseSizeClass,
) {
  const hasStyle = (appearance: PageAppearance | undefined) =>
    textStyles.some(({ id }) => id === appearance?.textStyle?.token);

  return sizeClassOrder(base).flatMap((size) => {
    const { appearance } = resolveNode(node, size, base);

    // What a state changes goes on top of this one.
    if (hasStyle(appearance)) {
      return [];
    }

    return [
      appearance,
      ...Object.values(node.stateOverrides ?? {}).map(
        (override) => override?.appearance,
      ),
    ].map((shown) => (hasStyle(shown) ? undefined : shown?.fontFamily));
  });
}

/**
 * The fonts that text of these pages is drawn in, at every size and in every
 * state. Text styles that none of them use are left out, as another app of the
 * project can use those, with fonts that are not for everyone.
 */
export function drawnFonts(
  documents: readonly PageDocument[],
  theme: Pick<ProjectTheme, 'textStyles'>,
  base: BaseSizeClass,
) {
  const used = new Set(
    documents.flatMap((document) => [...tokenUses(document)]),
  );

  const families = [
    ...documents.flatMap((document) =>
      document.nodes.flatMap((node) => ownFonts(node, theme, base)),
    ),
    ...theme.textStyles
      .filter(({ id }) => used.has(id))
      .map(({ fontFamily }) => fontFamily),
  ];

  return [...new Set(families.filter((family) => family !== undefined))];
}

/**
 * The tokens a page refers to that the theme doesn't have, or has as a
 * different kind of token than the field takes.
 */
export function missingTokens(
  document: PageDocument,
  theme: ProjectTheme | undefined,
) {
  const missing = tokenRefs(document)
    .filter(
      ({ kind, token }) =>
        !theme?.[kind].some((item: { id: string }) => item.id === token),
    )
    .map((ref) => ref.token);

  return [...new Set(missing)];
}

/** The contrast text needs against its background: WCAG AA. */
export const minimumContrast = 4.5;

/** What text in a role's color is read on, for each role that text has. */
const readOn = [
  ['text', 'background'],
  ['text', 'surface'],
  ['mutedText', 'background'],
  ['mutedText', 'surface'],
  ['onPrimary', 'primary'],
] as const;

/** Whether nothing behind a color shows through it. */
function isOpaque(value: string) {
  return (parse(value)?.alpha ?? 1) === 1;
}

/**
 * The theme's text colors that are hard to read, by the names of the color and
 * of what is behind it. Colors that let something show through are left out,
 * because their contrast depends on it.
 */
export function lowContrast(theme: ProjectTheme) {
  const byRole = new Map(
    theme.colors.flatMap((token) =>
      token.role ? [[token.role, token] as const] : [],
    ),
  );

  return (['light', 'dark'] as const).flatMap((scheme) =>
    readOn.flatMap(([textRole, behindRole]) => {
      const text = byRole.get(textRole);
      const behind = byRole.get(behindRole);

      if (
        !text ||
        !behind ||
        !isOpaque(text[scheme]) ||
        !isOpaque(behind[scheme])
      ) {
        return [];
      }

      const contrast = wcagContrast(text[scheme], behind[scheme]);

      return contrast < minimumContrast
        ? [{ scheme, text: text.name, behind: behind.name, contrast }]
        : [];
    }),
  );
}

function hex(color: Oklch) {
  return formatHex(clampChroma({ mode: 'oklch', ...color }, 'oklch'));
}

/**
 * Moves a color's lightness away from a background until it has enough
 * contrast, or as far as it can go.
 */
function legible(foreground: Oklch, background: string) {
  const step =
    wcagContrast(hex(foreground), '#ffffff') >
    wcagContrast(background, '#ffffff')
      ? -0.01
      : 0.01;
  let candidate = foreground;

  while (
    wcagContrast(hex(candidate), background) < minimumContrast &&
    candidate.l > 0 &&
    candidate.l < 1
  ) {
    candidate = {
      ...candidate,
      l: Math.min(1, Math.max(0, candidate.l + step)),
    };
  }

  return hex(candidate);
}

function pick<TItem>(items: readonly TItem[], random: () => number) {
  return items[Math.floor(random() * items.length)] as TItem;
}

function between(low: number, high: number, random: () => number) {
  return low + (high - low) * random();
}

/** One scheme's palette, from a hue and how strongly neutrals take it. */
function palette(
  scheme: ThemeScheme,
  hue: number,
  tint: number,
  accent: Oklch,
) {
  const dark = scheme === 'dark';
  const neutral = (l: number) => ({ l, c: tint, h: hue });
  const background = hex(neutral(dark ? 0.16 : 0.99));
  const surface = hex(neutral(dark ? 0.21 : 0.965));
  // The surface is the background closer in lightness to text in both
  // schemes, so text that reads on it reads on the background too.
  const primary = legible(accent, surface);

  return {
    background,
    surface,
    text: legible(neutral(dark ? 0.96 : 0.2), surface),
    mutedText: legible(neutral(dark ? 0.75 : 0.45), surface),
    primary,
    // Every color has at least 4.58:1 against white or black.
    onPrimary:
      wcagContrast('#ffffff', primary) >= wcagContrast('#000000', primary)
        ? '#ffffff'
        : '#000000',
    border: hex(neutral(dark ? 0.3 : 0.9)),
  };
}

const roundness = {
  sharp: { small: 2, medium: 4, large: 6 },
  soft: { small: 4, medium: 8, large: 16 },
  round: { small: 8, medium: 16, large: 28 },
} as const;

const typeScales = [1.2, 1.25, 1.333] as const;

/**
 * Rerolls the values of the theme's starter tokens: a palette, a roundness
 * and a font pairing with a type scale. Tokens keep their IDs and names, so
 * elements bound to them follow; tokens without a role and the spacing scale
 * are left alone. `families` are the fonts to choose from. `random` returns
 * numbers from 0 up to 1, like Math.random.
 */
export function randomizeTheme(
  theme: ProjectTheme,
  families: readonly string[],
  random: () => number = Math.random,
): ProjectTheme {
  const hue = between(0, 360, random);
  const tint = between(0.005, 0.03, random);
  const accent = {
    l: between(0.45, 0.62, random),
    c: between(0.12, 0.22, random),
    h: hue,
  };
  const light = palette('light', hue, tint, accent);
  const dark = palette('dark', hue, tint, {
    ...accent,
    l: between(0.7, 0.82, random),
  });
  const radii = roundness[pick(['sharp', 'soft', 'round'] as const, random)];
  const ratio = pick(typeScales, random);
  const heading = families.length > 0 ? pick(families, random) : undefined;
  const body = families.length > 0 ? pick(families, random) : undefined;
  const headingWeight = pick(['600', '700', '800'] as const, random);
  const sizes = {
    heading1: 16 * ratio ** 4,
    heading2: 16 * ratio ** 3,
    heading3: 16 * ratio ** 2,
    body: 16,
    small: 16 / ratio,
    button: 16,
  };

  return {
    ...theme,
    colors: theme.colors.map((token) =>
      token.role
        ? { ...token, light: light[token.role], dark: dark[token.role] }
        : token,
    ),
    radii: theme.radii.map((token) =>
      token.role ? { ...token, value: radii[token.role] } : token,
    ),
    textStyles: theme.textStyles.map((token) => {
      if (!token.role) {
        return token;
      }

      const isHeading = token.role.startsWith('heading');
      const fontSize = Math.round(sizes[token.role]);

      return {
        ...token,
        fontFamily: (isHeading ? heading : body) ?? token.fontFamily,
        fontSize,
        fontWeight: isHeading
          ? headingWeight
          : token.role === 'button'
            ? '600'
            : '400',
        // Large type needs less leading than body text.
        lineHeight: isHeading ? (fontSize >= 36 ? 1.1 : 1.25) : 1.5,
        letterSpacing: isHeading && fontSize >= 36 ? -0.5 : 0,
      };
    }),
  };
}
