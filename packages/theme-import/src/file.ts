import { type ProjectTheme, projectTheme } from '@texivora/kernel';
import { z } from 'zod';
import { themeCollection } from './collection';
import { readCss } from './css';
import { readDesignTokens } from './design-tokens';
import { themeFileFormat } from './export';
import type { ImportedTheme } from './types';

/** The largest file that is read, in bytes. */
export const maximumThemeFile = 1024 * 1024;

const exported = z.object({
  format: z.literal(themeFileFormat),
  theme: projectTheme,
});

/** Why a file could not be imported, in words for the person. */
export class ThemeFileError extends Error {
  override name = 'ThemeFileError';
}

function readExport(theme: ProjectTheme): ImportedTheme {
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

function readJson(text: string) {
  let file: unknown;

  try {
    file = JSON.parse(text);
  } catch {
    throw new ThemeFileError('This file is not valid JSON.');
  }

  if (typeof file !== 'object' || file === null || Array.isArray(file)) {
    throw new ThemeFileError('This file has no design tokens.');
  }

  if ('format' in file && file.format === themeFileFormat) {
    const theme = exported.safeParse(file);

    if (!theme.success) {
      throw new ThemeFileError(
        'This theme was changed after it was exported and can’t be read.',
      );
    }

    return readExport(theme.data.theme);
  }

  return readDesignTokens(file as Record<string, unknown>);
}

/**
 * Reads a theme exported from Texivora, design tokens or a stylesheet's custom
 * properties. What the file is follows from its contents, not its name.
 */
export function readThemeFile(text: string): ImportedTheme {
  if (text.length > maximumThemeFile) {
    throw new ThemeFileError('Choose a file of at most 1 MB.');
  }

  const content = text.replace(/^\uFEFF/, '').trim();
  const theme = /^[{[]/.test(content) ? readJson(content) : readCss(content);

  if (
    [
      theme.colors,
      theme.spacing,
      theme.radii,
      theme.textStyles,
      theme.fonts,
    ].every((values) => values.length === 0)
  ) {
    throw new ThemeFileError(
      'No colors, spacing, radii or text styles were found in this file.',
    );
  }

  return theme;
}
