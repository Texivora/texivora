import { z } from 'zod';

export const applicationIconShape = z.enum(['circle', 'rounded', 'square']);
/** The canvas view a page opens in when its link does not name one. */
export const canvasView = z.enum(['page', 'overview', 'split']);
/**
 * The Studio tab a plain click on a link opens in. Ctrl, Cmd and middle
 * clicks always open a new tab.
 */
export const linkTarget = z.enum(['current', 'new']);
export const appearanceInput = z.object({
  iconShape: applicationIconShape,
  canvasView,
  linkTarget,
});
export const defaultAppearance = {
  iconShape: 'circle',
  canvasView: 'page',
  linkTarget: 'current',
} as const;

export type CanvasView = z.infer<typeof canvasView>;
export type LinkTarget = z.infer<typeof linkTarget>;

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

/**
 * The tab a link opens in: the project's choice, else the workspace's, else
 * the person's own default.
 */
export function defaultLinkTarget(choices: {
  project: LinkTarget | null;
  workspace: LinkTarget | null;
  user: LinkTarget;
}) {
  return choices.project ?? choices.workspace ?? choices.user;
}
