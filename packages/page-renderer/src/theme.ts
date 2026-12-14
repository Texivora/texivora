import {
  colorVariable,
  type ProjectTheme,
  type ThemeScheme,
} from '@texivora/kernel';

function colors(theme: ProjectTheme, scheme: ThemeScheme) {
  return theme.colors
    .map((token) => `${colorVariable(token.id)}:${token[scheme]}`)
    .join(';');
}

/**
 * The theme's colors as CSS custom properties, in the color scheme the site
 * uses. Token IDs and colors are validated by the kernel, so both are safe
 * in a stylesheet.
 */
export function themeStylesheet(theme: ProjectTheme) {
  switch (theme.colorScheme) {
    case 'light':
      return `:root{color-scheme:light;${colors(theme, 'light')}}`;
    case 'dark':
      return `:root{color-scheme:dark;${colors(theme, 'dark')}}`;
    case 'system':
      return [
        `:root{color-scheme:light dark;${colors(theme, 'light')}}`,
        `@media (prefers-color-scheme: dark){:root{${colors(theme, 'dark')}}}`,
      ].join('\n');
  }
}
