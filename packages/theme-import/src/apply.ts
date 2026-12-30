import { fontName, type ProjectTheme, uniqueTokenName } from '@texivora/kernel';
import { fontTargets } from './match';
import type { ImportedTextStyle, ImportedTheme, ThemeMatches } from './types';

type NewId = (prefix: 'color' | 'space' | 'radius' | 'text') => string;
type TextStyle = ProjectTheme['textStyles'][number];
type TokenKind = 'colors' | 'spacing' | 'radii' | 'textStyles';

/** The most tokens of one kind a theme holds. */
const maximumTokens = 100;

/**
 * The imported values that would become new tokens: those no token takes, as
 * far as the theme has room for them.
 */
export function newTokens(
  theme: ProjectTheme,
  imported: ImportedTheme,
  matches: ThemeMatches,
) {
  function rest<Value extends { key: string }>(
    kind: TokenKind,
    values: readonly Value[],
  ) {
    const taken = new Set(theme[kind].map((token) => matches[token.id]));

    return values
      .filter((value) => !taken.has(value.key))
      .slice(0, maximumTokens - theme[kind].length);
  }

  return {
    colors: rest('colors', imported.colors),
    spacing: rest('spacing', imported.spacing),
    radii: rest('radii', imported.radii),
    textStyles: rest('textStyles', imported.textStyles),
  };
}

/** The fields a text style sets, without those it leaves open. */
function styleFields(style: Partial<ImportedTextStyle>) {
  const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing } = style;

  return Object.fromEntries(
    Object.entries({
      fontFamily,
      fontSize,
      fontWeight,
      lineHeight,
      letterSpacing,
    }).filter(([, value]) => value !== undefined),
  ) as Partial<Omit<TextStyle, 'id' | 'name' | 'role'>>;
}

/**
 * A theme with the imported values in the tokens that take them, and the
 * others as new tokens when `addRest` says so. Tokens keep their IDs, names
 * and roles, and none is ever removed, because pages may use them.
 */
export function applyImport(
  theme: ProjectTheme,
  imported: ImportedTheme,
  options: {
    matches: ThemeMatches;
    addRest: boolean;
    /** Whether to publish in the colors the file does, when it says so. */
    useScheme: boolean;
    newId: NewId;
  },
): ProjectTheme {
  const { matches, addRest, useScheme, newId } = options;
  const chosen = <Value extends { key: string }>(
    values: readonly Value[],
    id: string,
  ) => values.find((value) => value.key === matches[id]);
  const heading = chosen(imported.fonts, fontTargets.heading)?.family;
  const body = chosen(imported.fonts, fontTargets.body)?.family;
  const next: ProjectTheme = {
    ...theme,
    colorScheme: (useScheme && imported.colorScheme) || theme.colorScheme,
    colors: theme.colors.map((token) => {
      const color = chosen(imported.colors, token.id);

      return color
        ? {
            ...token,
            light: color.light,
            dark: imported.hasDark ? color.dark : token.dark,
          }
        : token;
    }),
    spacing: theme.spacing.map((token) => ({
      ...token,
      value: chosen(imported.spacing, token.id)?.value ?? token.value,
    })),
    radii: theme.radii.map((token) => ({
      ...token,
      value: chosen(imported.radii, token.id)?.value ?? token.value,
    })),
    textStyles: theme.textStyles.map((token) => {
      const font = token.role?.startsWith('heading')
        ? heading
        : token.role && body;

      return {
        ...token,
        ...(font && { fontFamily: font }),
        ...styleFields(chosen(imported.textStyles, token.id) ?? {}),
      };
    }),
  };

  if (!addRest) {
    return next;
  }

  const rest = newTokens(theme, imported, matches);
  const text = next.textStyles.find((token) => token.role === 'body');

  // One at a time, so two values with one name still get names of their own.
  for (const { name, light, dark } of rest.colors) {
    next.colors.push({
      id: newId('color'),
      name: uniqueTokenName(name, next.colors),
      light,
      dark,
    });
  }

  for (const kind of ['spacing', 'radii'] as const) {
    for (const { name, value } of rest[kind]) {
      next[kind].push({
        id: newId(kind === 'spacing' ? 'space' : 'radius'),
        name: uniqueTokenName(name, next[kind]),
        value,
      });
    }
  }

  for (const style of rest.textStyles) {
    next.textStyles.push({
      fontFamily: text?.fontFamily ?? 'sans-serif',
      fontSize: text?.fontSize ?? 16,
      fontWeight: text?.fontWeight ?? '400',
      lineHeight: text?.lineHeight ?? 1.5,
      letterSpacing: text?.letterSpacing ?? 0,
      ...styleFields(style),
      id: newId('text'),
      name: uniqueTokenName(style.name, next.textStyles),
    });
  }

  return next;
}

/** The same import with the project's own fonts where it asks for them. */
export function withFonts(
  imported: ImportedTheme,
  families: readonly string[],
): ImportedTheme {
  function ownFont(original: string | undefined) {
    return families.find(
      (family) => fontName(family).toLowerCase() === original?.toLowerCase(),
    );
  }

  return {
    ...imported,
    fonts: imported.fonts.map((font) => ({
      ...font,
      family: ownFont(font.original) ?? font.family,
    })),
    textStyles: imported.textStyles.map((style) => {
      const { fontFamily, originalFont } = style;
      const own = ownFont(originalFont ?? (fontFamily && fontName(fontFamily)));

      return {
        ...style,
        fontFamily: own ?? fontFamily,
        // A theme from another project names fonts that this one may lack.
        isFontMissing: !originalFont && fontFamily !== undefined && !own,
      };
    }),
  };
}
