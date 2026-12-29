import { answeredBy, definePlugin, placeholder } from '@texivora/plugin-sdk';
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
  },
});
