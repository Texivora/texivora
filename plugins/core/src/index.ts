import {
  action,
  answeredBy,
  definePlugin,
  placeholder,
  query,
} from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Someone in a project, whom the core asks about. */
export const checkedPerson = z.strictObject({
  id: z.string().min(1),
  projectId: z.string().min(1),
});

/** One thing that they can't do. */
export const rule = z.strictObject({
  /** Such as `workspace.publishSite`, or `notes.create` for one of a plugin. */
  action: z.string().min(1).max(100),
  allows: z.literal(false),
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
  offers: {
    /**
     * Asked before everything that someone does, apart from the workspace's
     * owner, who can always do everything.
     */
    checkpoint: placeholder({
      label: 'What people can’t do',
      accepts: z.strictObject({
        decides: answeredBy({ input: checkedPerson, output: z.array(rule) }),
      }),
    }),
    versions: query({
      label: 'See if there is a new version',
      output: versions,
    }),
    /**
     * Saves what it can first. It does not refresh when that leaves something,
     * and says whether a refresh would keep it.
     */
    refresh: action({
      label: 'Get the newest version',
      input: refreshInput,
      output: z.enum(['refreshing', 'kept', 'lost']),
    }),
  },
});
