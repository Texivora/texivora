import { definePlugin, settingChangeSchema } from '@texivora/plugin-sdk';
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
  actions: {
    editPages: { label: 'Change pages' },
    editComponents: { label: 'Change components' },
    editImages: { label: 'Add and change images' },
    /** Also variables, and the data to design with. */
    editData: { label: 'Change collections' },
    /** The ones that visitors see. */
    editItems: { label: 'Change and publish items' },
  },
  placeholders: {
    /** What people can have an element do when a visitor presses it. */
    elementActions: {
      label: 'What elements can do',
      accepts: elementAction,
      describe: ({ label, description }) => ({ label, value: description }),
    },
  },
});
