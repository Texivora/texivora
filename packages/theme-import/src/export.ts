import type { ProjectTheme } from '@texivora/kernel';

/** What marks a file as a theme exported from Texivora. */
export const themeFileFormat = 'texivora-theme';

/** A theme as the text of a file that `readThemeFile` reads back. */
export function exportTheme(theme: ProjectTheme) {
  return `${JSON.stringify({ format: themeFileFormat, theme }, null, 2)}\n`;
}
