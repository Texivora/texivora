import {
  type ColorScheme,
  colorScheme,
  colorVariable,
  type ProjectTheme,
  type ThemeScheme,
} from '@texivora/kernel';

function colors(theme: ProjectTheme, scheme: ThemeScheme) {
  return theme.colors
    .map((token) => `${colorVariable(token.id)}:${token[scheme]}`)
    .join(';');
}

/** The rules of one scheme, for the root of a page as `root` selects it. */
function schemeRules(theme: ProjectTheme, scheme: ColorScheme, root = ':root') {
  switch (scheme) {
    case 'light':
      return [`${root}{color-scheme:light;${colors(theme, 'light')}}`];
    case 'dark':
      return [`${root}{color-scheme:dark;${colors(theme, 'dark')}}`];
    case 'system':
      return [
        `${root}{color-scheme:light dark;${colors(theme, 'light')}}`,
        `@media (prefers-color-scheme: dark){${root}{${colors(theme, 'dark')}}}`,
      ];
  }
}

/**
 * The theme's colors as CSS custom properties, in the color scheme the site
 * uses, or with `isChosen` in the one that its root says visitors chose. Token
 * IDs and colors are validated by the kernel, so both are safe in a
 * stylesheet.
 */
export function themeStylesheet(theme: ProjectTheme, isChosen = false) {
  return (
    isChosen
      ? colorScheme.options.flatMap((scheme) =>
          schemeRules(theme, scheme, `:root[data-scheme=${scheme}]`),
        )
      : schemeRules(theme, theme.colorScheme)
  ).join('\n');
}
