import type { ImportedTheme } from '@texivora/theme-import';

/** Reads a theme file in the browser. The reader loads when first needed. */
export async function readFile([
  file,
  ...others
]: File[]): Promise<ImportedTheme> {
  if (!file || others.length > 0) {
    throw new Error('Choose one file at a time.');
  }

  const { maximumThemeFile, readThemeFile, ThemeFileError } = await import(
    '@texivora/theme-import/file'
  );

  if (file.size > maximumThemeFile) {
    throw new ThemeFileError('Choose a file of at most 1 MB.');
  }

  return readThemeFile(await file.text());
}
