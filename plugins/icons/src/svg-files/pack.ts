import type { IconDrawing } from '@texivora/kernel';

/** What an SVG file draws, as an icon of a pack. */
export type SvgIcon = {
  width: number;
  height: number;
  /** In the colors that the file has. */
  body: string;
  /** In the color of the text around it, if the file has only one color. */
  textBody?: string;
};

/** The files someone chose, as the icons they can become. */
export type SvgPack = {
  /** The folder they were in, to name the pack after. */
  folder: string;
  icons: { name: string; icon: SvgIcon }[];
  leftOut: { path: string; reason: string }[];
  /** The text of a license file that was among them. */
  license: string | undefined;
};

/** What the icons draw, in their own colors or in that of the text. */
export function drawSvgIcons(
  icons: SvgPack['icons'],
  textColor: boolean,
): Record<string, IconDrawing> {
  return Object.fromEntries(
    icons.map(({ name, icon: { width, height, body, textBody } }) => [
      name,
      { width, height, body: textColor ? (textBody ?? body) : body },
    ]),
  );
}
