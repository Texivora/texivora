import { iconName } from '@texivora/base-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Its key, such as `theme`, which is a part of the address of the screen. */
const screen = z.string().regex(/^[a-z][a-z\d]{0,39}$/i);

export const openInput = z.strictObject({ projectId: z.string(), screen });

/** What a screen of a project gets. */
export const screenProps = {
  projectId: z.string(),
  /** Where the first site of the project is, such as `https://bakery.texivora.app`. */
  site: z.string().optional(),
  /** What is open in the screen, by a name of its own. The address keeps it. */
  opened: z.string().optional(),
  /** Opens something else, or nothing. */
  onOpen: z.custom<(opened?: string) => void>(
    (value) => typeof value === 'function',
  ),
  /** Where that is, for a link to it. */
  addressOf: z.custom<(opened?: string) => string>(
    (value) => typeof value === 'function',
  ),
};
export type ScreenProps = z.infer<z.ZodObject<typeof screenProps>>;

/** The location a screen needs while its data is loading. */
export const screenLoadingProps = {
  projectId: screenProps.projectId,
  opened: screenProps.opened,
  addressOf: screenProps.addressOf,
};
export type ScreenLoadingProps = z.infer<
  z.ZodObject<typeof screenLoadingProps>
>;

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
export const tabs = defineFeaturePlugin({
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
        view: view(screenProps).optional(),
        /** The shape of the screen until it is there. */
        loading: view(screenLoadingProps).optional(),
        /** Its buttons in the bar, which do nothing until then. */
        loadingActions: view(screenLoadingProps).optional(),
      }),
    },
  },
});
