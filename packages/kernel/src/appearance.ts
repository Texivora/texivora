import { z } from 'zod';

export const applicationIconShape = z.enum(['circle', 'rounded', 'square']);
/** The canvas view a page opens in when its link does not name one. */
export const canvasView = z.enum(['page', 'overview', 'split']);
export const appearanceInput = z.object({
  iconShape: applicationIconShape,
  canvasView,
});
export const defaultAppearance = {
  iconShape: 'circle',
  canvasView: 'page',
} as const;

export type CanvasView = z.infer<typeof canvasView>;

/**
 * The view a page opens in: the project's choice, else the workspace's, else
 * the person's own default.
 */
export function defaultCanvasView(choices: {
  project: CanvasView | null;
  workspace: CanvasView | null;
  user: CanvasView;
}) {
  return choices.project ?? choices.workspace ?? choices.user;
}
