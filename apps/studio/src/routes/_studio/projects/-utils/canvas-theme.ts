import {
  adaptTheme,
  type ColorScheme,
  type ProjectTheme,
  type SizeClass,
  type ThemeScheme,
} from '@texivora/kernel';

export type CanvasTheme = {
  /** The theme canvases draw with: the draft while there is one. */
  theme: ProjectTheme | undefined;
  /**
   * The draft or saved theme before any page adapted it, so each page
   * adapts it once, by its own rules.
   */
  projectTheme: ProjectTheme | undefined;
  /** The saved theme, which publishing uses. */
  saved: ProjectTheme | undefined;
  /** The colors that canvases draw with. */
  scheme: ThemeScheme;
  /** What was chosen to show, which can be to follow the device. */
  chosenScheme: ColorScheme;
  /** The size class canvases show, or undefined for each app's base. */
  size: SizeClass | undefined;
};

/** The canvas theme for one page in a size class; see `SizeClassCanvasTheme`. */
export function sizeClassTheme(
  canvas: CanvasTheme,
  size: SizeClass,
  adapting: boolean,
): CanvasTheme {
  return {
    ...canvas,
    theme:
      adapting && canvas.projectTheme
        ? adaptTheme(canvas.projectTheme, size)
        : canvas.projectTheme,
  };
}
