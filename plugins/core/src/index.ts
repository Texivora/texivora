import { answeredBy, definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Such as `workspace.publishSite`, or `notes.create` for one of a plugin. */
export const actionName = z.string().min(1).max(100);

/** The role that someone has in a project. Only a plugin knows what it means. */
export const roleId = z.string().min(1).max(100);

/** Someone whom the core asks about, with their projects in one workspace. */
export const checkedPerson = z.strictObject({
  id: z.string().min(1),
  grants: z.array(
    z.strictObject({ projectId: z.string().min(1), role: roleId }),
  ),
});

/** What they can do in one project: everything or nothing, `except` for these. */
export const projectAccess = z.strictObject({
  projectId: z.string().min(1),
  startsWith: z.enum(['everything', 'nothing']),
  except: z.array(actionName),
});

/** Something that a person can or can't do. */
export const personAction = z.strictObject({
  name: actionName,
  /** What to call it, such as `Publish the site`. */
  label: z.string().min(1),
  /** What the plugin that it belongs to is called. */
  plugin: z.string().min(1),
});

/** Which version of the app runs, and what a newer one changes. */
export const versions = z.strictObject({
  /** What the app is called, such as `Studio`. */
  name: z.string().min(1),
  running: z.string().min(1),
  /** The same as `running` when there is nothing newer. */
  newest: z.string().min(1),
  /** What changed since the running version, newest first. */
  notes: z.array(
    z.strictObject({
      version: z.string().min(1),
      changes: z.array(z.string()),
    }),
  ),
  /** How many older versions the notes leave out. */
  earlier: z.number().int().nonnegative(),
});

export const refreshInput = z.strictObject({
  /** Goes on when some changes could not be saved. */
  evenUnsaved: z.boolean(),
});

/** What every app has, for the plugins that decide how it works. */
export const core = definePlugin({
  type: 'feature',
  name: 'Core',
  author: 'Texivora',
  placeholders: {
    /**
     * Asked before everything that someone does, apart from the workspace's
     * owner, who can always do everything. They can do what every plugin here
     * allows, and nothing in a project that one leaves out.
     */
    checkpoint: {
      label: 'What people can do',
      accepts: z.strictObject({
        decides: answeredBy({
          input: checkedPerson,
          output: z.array(projectAccess),
        }),
      }),
    },
  },
  queries: {
    /** Without those that only the owner of a workspace can do. */
    actions: {
      label: 'See what people can do',
      output: z.array(personAction),
    },
    versions: {
      label: 'See if there is a new version',
      output: versions,
    },
  },
  actions: {
    /**
     * Saves what it can first. It does not refresh when that leaves something,
     * and says whether a refresh would keep it.
     */
    refresh: {
      label: 'Get the newest version',
      input: refreshInput,
      output: z.enum(['refreshing', 'kept', 'lost']),
    },
  },
});
