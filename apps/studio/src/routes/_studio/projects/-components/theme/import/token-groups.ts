import type { ProjectTheme } from '@texivora/kernel';
import {
  fontTargets,
  type ImportedTheme,
  suggestMatches,
} from '@texivora/theme-import';

const titles = {
  colors: 'Colors',
  fonts: 'Fonts',
  textStyles: 'Text styles',
  radii: 'Radii',
  spacing: 'Spacing',
} as const;
type Kind = keyof typeof titles;

/**
 * The theme's tokens an import can replace, by kind: those with a set purpose,
 * and those a value was suggested for.
 */
export function tokenGroups(theme: ProjectTheme, imported: ImportedTheme) {
  const suggested = suggestMatches(theme, imported);
  const heading = theme.textStyles.find((token) => token.role === 'heading1');
  const body = theme.textStyles.find((token) => token.role === 'body');
  // A theme has no font tokens. Its text styles name their fonts.
  const fonts = [
    { id: fontTargets.heading, name: 'Headings', style: heading },
    { id: fontTargets.body, name: 'Body', style: body },
  ].map(({ style, ...font }) => ({
    ...font,
    family: style?.fontFamily ?? 'sans-serif',
    original: '',
  }));
  const tokens = { ...theme, fonts };

  return (Object.keys(titles) as Kind[])
    .filter((kind) => imported[kind].length > 0)
    .map((kind) => ({
      kind,
      title: titles[kind],
      values: imported[kind],
      tokens: tokens[kind].filter(
        (token) =>
          kind === 'fonts' ||
          ('role' in token && token.role) ||
          suggested[token.id] !== undefined,
      ),
    }))
    .filter((group) => group.tokens.length > 0);
}
