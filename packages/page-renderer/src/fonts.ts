import { type FontFace, type FontFiles, fontName } from '@texivora/kernel';

/** Where a release keeps the files of the fonts it uses. */
export const siteFontsDirectory = '_site/fonts/';

/** What a file of a font is called, where fonts of all plugins are together. */
export function fontFileName({
  plugin,
  file,
}: Pick<FontFace, 'plugin' | 'file'>) {
  return `${plugin}.${file}.woff2`;
}

/** Where a release serves a file of a font, from the root of the site. */
export function siteFontPath(face: Pick<FontFace, 'plugin' | 'file'>) {
  return `${siteFontsDirectory}${fontFileName(face)}`;
}

/**
 * The rules that load fonts, each file only once a page has text that needs it.
 * Everything in them was checked, so it can be written as it is. A file that
 * `src` has no address for is left out.
 */
export function fontStylesheet(
  fonts: readonly FontFiles[],
  src: (face: FontFace) => string | undefined,
) {
  return fonts
    .flatMap(({ family, faces }) =>
      faces.flatMap((face) => {
        const address = src(face);

        return address
          ? [
              `${[
                `@font-face{font-family:"${fontName(family)}"`,
                `font-style:${face.style}`,
                `font-weight:${face.weight}`,
                'font-display:swap',
                `src:url("${address}") format("woff2")`,
                ...(face.characters
                  ? [`unicode-range:${face.characters}`]
                  : []),
              ].join(';')}}`,
            ]
          : [];
      }),
    )
    .join('\n');
}
