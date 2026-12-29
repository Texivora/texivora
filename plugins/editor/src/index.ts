import {
  definePlugin,
  placeholder,
  settingChangeSchema,
} from '@texivora/plugin-sdk';
import { z } from 'zod';

const elementAction = z.strictObject({
  /** What people choose it by, such as `Toggle theme`. */
  label: z.string().trim().min(1).max(40),
  /** One sentence on what it does for visitors. */
  description: z.string().trim().min(1).max(300),
  does: settingChangeSchema,
});

/** Where people build pages, for other plugins to add to. */
export const editor = definePlugin({
  type: 'feature',
  name: 'Editor',
  author: 'Texivora',
  offers: {
    /** What people can have an element do when a visitor presses it. */
    elementActions: placeholder({
      label: 'What elements can do',
      accepts: elementAction,
      describe: ({ label, description }) => ({ label, value: description }),
    }),
  },
});
