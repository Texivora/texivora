import { defineFeaturePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { openInput, tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

const linkProps = {
  projectId: z.string(),
  location: z.string(),
  /** The key of the screen. */
  opens: openInput.shape.screen,
  /** What someone presses. It gets where it leads, and if that is shown. */
  item: view({ href: z.string(), isActive: z.boolean() }),
};

/**
 * Makes anything that leads somewhere open a tab. The sidebar and the tabs
 * know nothing of each other, and this joins them.
 */
export const tabLink = defineFeaturePlugin({
  name: 'Tab link',
  about: {
    description: 'Links that open in a tab of Studio.',
  },
  uses: { tabs },
  components: { link: { props: linkProps } },
  placeholders: {
    /** More that someone can do with a screen, in the menu of a right click. */
    menu: {
      label: 'Menu of a link to a screen',
      accepts: z.strictObject({
        /** The screens that it is for. */
        screens: z.array(openInput.shape.screen).min(1),
        view: view({ projectId: z.string() }),
      }),
    },
  },
});
