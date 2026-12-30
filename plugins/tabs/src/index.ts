import { iconName } from '@texivora/base-ui-plugin';
import { definePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Its key, such as `theme`, which is a part of the address of the screen. */
const screen = z.string().regex(/^[a-z][a-z\d]{0,39}$/i);

export const openInput = z.strictObject({ projectId: z.string(), screen });

/** Where a screen of a project is. */
export function screenAddress({
  projectId,
  screen,
}: z.infer<typeof openInput>) {
  return `/projects/${projectId}/${screen}`;
}

/**
 * The tabs of Studio, and the screens of a project that they can show. A
 * screen needs nothing in the sidebar for that.
 */
export const tabs = definePlugin({
  type: 'feature',
  name: 'Tabs',
  actions: {
    /** In a tab of its own, or in the one that already shows it. */
    open: { label: 'Open in a new tab', input: openInput, browser: true },
  },
  placeholders: {
    /** The key of each one is what others open it by. */
    screens: {
      label: 'Screens of a project',
      accepts: z.strictObject({
        title: z.string().trim().min(1).max(30),
        /** What it is, in a few words. */
        summary: z.string().trim().min(1).max(60),
        icon: iconName,
        /** Whether published sites show what changes there. */
        changesSites: z.boolean().optional(),
        /**
         * The screen itself, below the bar with its title. Without one, the
         * app has a screen of its own at that address.
         */
        view: view({ projectId: z.string() }).optional(),
        /** The shape of the screen until it is there. */
        loading: view({ projectId: z.string() }).optional(),
        /** Its buttons in the bar, which do nothing until then. */
        loadingActions: view({ projectId: z.string() }).optional(),
      }),
    },
  },
});
