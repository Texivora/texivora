import { definePlugin, view } from '@texivora/plugin-sdk';
import * as sidebarUi from '@texivora/sidebar-ui-plugin';
import { z } from 'zod';

const placeProps = {
  projectId: z.string(),
  /** The path of what someone sees now, to show which entry leads there. */
  location: z.string(),
};
export type PlaceProps = z.infer<z.ZodObject<typeof placeProps>>;

const appProps = { ...placeProps, appId: z.string() };
export type AppProps = z.infer<z.ZodObject<typeof appProps>>;

/** What an entry is called decides its place, and what a search finds. */
const label = z.string().trim().min(1).max(30);

/**
 * The sidebar of a project. It has the groups and the order in them, and knows
 * nothing of what an entry does.
 */
export const sidebar = definePlugin({
  type: 'feature',
  name: 'Sidebar',
  author: 'Texivora',
  uses: { ...sidebarUi },
  components: {
    /** The groups that are about all of the project. */
    projectGroups: { props: { ...placeProps, search: z.string() } },
    /** What each app has besides its pages. */
    appEntries: { props: { ...appProps, search: z.string() } },
  },
  placeholders: {
    project: {
      label: 'What the whole project shares',
      accepts: z.strictObject({ label, view: view(placeProps) }),
    },
    app: {
      label: 'In each app',
      accepts: z.strictObject({
        label,
        /** Other words that a search finds it by. */
        keywords: z.array(label).optional(),
        view: view(appProps),
      }),
    },
  },
});
