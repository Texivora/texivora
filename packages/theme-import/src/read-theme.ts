import type { ProjectTheme } from '@texivora/kernel';
import { themeCollection } from './collection';
import type { ImportedTheme } from './types';

/** A theme from Texivora as an import, in which each value says what it is for. */
export function readTheme(theme: ProjectTheme): ImportedTheme {
  const keyed = <Token extends { id: string }>(token: Token) => ({
    ...token,
    key: token.id,
  });

  return {
    ...themeCollection().theme,
    colors: theme.colors.map(keyed),
    spacing: theme.spacing.map(keyed),
    radii: theme.radii.map(keyed),
    textStyles: theme.textStyles.map(keyed),
    hasDark: true,
    colorScheme: theme.colorScheme,
  };
}
