import { definePlugin, settingChangeSchema, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const elementAction = z.strictObject({
  /** What people choose it by, such as `Toggle theme`. */
  label: z.string().trim().min(1).max(40),
  /** One sentence on what it does for visitors. */
  description: z.string().trim().min(1).max(300),
  does: settingChangeSchema,
});

/** One element, as what someone can't do to it names it. */
const elementProps = {
  projectId: z.string().min(1),
  /** The page or the component that it is in, and the element. */
  target: z.array(z.string().min(1)).min(1),
  /** What changes it, such as `editor.editPages`. */
  action: z.string().min(1),
  /** What shows it, or nothing if people always see it. */
  viewAction: z.string().min(1).nullable(),
};

const pageProps = {
  projectId: z.string().min(1),
  pageId: z.string().min(1),
  /** What shows it, such as `workspace.viewProject`. */
  viewAction: z.string().min(1),
};

/** Where people build pages, for other plugins to add to. */
export const editor = definePlugin({
  type: 'feature',
  name: 'Editor',
  author: 'Texivora',
  actions: {
    editPages: { label: 'Change pages' },
    // Components are opened from a page, which shows them in use.
    editComponents: { label: 'Change components, along with pages' },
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
    /** At the top of the inspector. Only the workspace's owner sees them. */
    elementControls: {
      label: 'What the owner decides about an element',
      accepts: z.strictObject({
        view: view({
          ...elementProps,
          /** What an element is made of, for rules about some of it. */
          parts: z.array(
            z.strictObject({ name: z.string().min(1), label: z.string() }),
          ),
          /** Saves the element, so that a rule can be about it. */
          onBeforeChange: z.custom<() => Promise<void>>(
            (value) => typeof value === 'function',
          ),
        }),
      }),
    },
    /** In the settings of a page. Only the workspace's owner sees them. */
    pageControls: {
      label: 'What the owner decides about a page',
      accepts: z.strictObject({ view: view(pageProps) }),
    },
    /** Beside its name in the list of pages. Only the owner sees them. */
    pageMarks: {
      label: 'What the owner decided, in the list of pages',
      accepts: z.strictObject({ view: view(pageProps) }),
    },
    /** Beside its name in the layers. Only the workspace's owner sees them. */
    layerMarks: {
      label: 'What the owner decided, in the layers',
      accepts: z.strictObject({ view: view(elementProps) }),
    },
  },
});
