import { defineFeaturePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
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

export const resourcesProps = {
  ...placeProps,
  /** The apps of the project, each with entries of its own. */
  apps: z.array(z.strictObject({ id: z.string(), name: z.string() })),
};
export type ResourcesProps = z.infer<z.ZodObject<typeof resourcesProps>>;

export const backendProps = {
  ...placeProps,
  backendId: z.string(),
  /** What someone looks for in the sidebar, or nothing. */
  search: z.string(),
};
export type BackendProps = z.infer<z.ZodObject<typeof backendProps>>;

/** What an entry is called decides its place. */
const label = z.string().trim().min(1).max(30);

/**
 * The sidebar of a project. It has the groups, a menu for the rest, and the
 * order in them, and knows nothing of what an entry does.
 */
export const sidebar = defineFeaturePlugin({
  name: 'Sidebar',
  about: {
    description: 'The menu with the parts of a project.',
  },
  uses: { ...sidebarUi },
  components: {
    /** A button for the header, with a menu of everything besides the groups. */
    resources: { props: resourcesProps },
    /** What the Backend that the apps share has. */
    backendGroups: { props: backendProps },
  },
  placeholders: {
    project: {
      label: 'In the menu of a project',
      accepts: z.strictObject({ label, view: view(placeProps) }),
    },
    app: {
      label: 'In the menu of a project, for each app',
      accepts: z.strictObject({ label, view: view(appProps) }),
    },
    /** Each is a group, and finds what someone looks for in it itself. */
    backend: {
      label: 'In the Backend',
      accepts: z.strictObject({ label, view: view(backendProps) }),
    },
  },
});
