import { pageValues } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { settingChangeSchema, view } from '@texivora/plugin-sdk';
import { projectImages } from '@texivora/workspace-plugin';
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

/** What the settings of a page get that a plugin adds. */
export const pageSettingsProps = {
  projectId: z.string(),
  appId: z.string(),
  pageName: z.string(),
  /** Whether its site opens with it. */
  isHome: z.boolean(),
  /** What the project says about itself. */
  siteName: z.string(),
  siteDescription: z.string(),
  /** Where the page is, once its site was published. */
  address: z.string().nullable(),
  /** What the plugin keeps about the page now. */
  values: pageValues,
  /** Replaces all of them. It is saved with the page, and can be undone. */
  onChange: z.custom<(values: PageValues) => void>(
    (value) => typeof value === 'function',
  ),
  ...projectImages,
};
type PageValues = z.infer<typeof pageValues>;
export type PageSettingsProps = z.infer<z.ZodObject<typeof pageSettingsProps>>;

/** What a section of the inspector is about. */
export const inspectorSectionProps = {
  projectId: z.string(),
  /** The page or the component that it is in, and the element. */
  target: z.array(z.string().min(1)).min(1),
  /** Whether nothing of the element can be changed now. */
  isDisabled: z.boolean(),
};

/** What a tool of the canvas gets. */
export const canvasToolProps = {
  projectId: z.string(),
  /** Whether nothing can be added to the page now. */
  isDisabled: z.boolean(),
};
export type CanvasToolProps = z.infer<z.ZodObject<typeof canvasToolProps>>;

/**
 * A value of an element that is an image of the project's library. People
 * choose it there, and `render` gets its address.
 */
export function pageImage() {
  return z.string().meta({ isPageImage: true });
}

const pageElement = z.strictObject({
  /** What people choose it by, such as `Badge`. */
  label: z.string().trim().min(1).max(30),
  /** One sentence on what it is for. */
  description: z.string().trim().min(1).max(300),
  /** How large it starts, in pixels. */
  size: z.strictObject({
    width: z.number().positive().max(2000),
    height: z.number().positive().max(2000),
  }),
  /**
   * A `ui` plugin that says what it draws with `render`, as a site runs none
   * of its code, and what it has at the start.
   */
  view: view(),
});
export type ElementPlace = z.infer<typeof pageElement>;

/** Where people build pages, for other plugins to add to. */
export const editor = defineFeaturePlugin({
  name: 'Editor',
  actions: {
    editPages: { label: 'Change pages' },
    /** For people who don't design, such as clients. */
    editContent: { label: 'Change the words and images of pages' },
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
    /**
     * What people can put on a page. The page keeps which plugin it is of, its
     * props and its CSS, and never the HTML that comes of them.
     */
    elements: {
      label: 'On pages',
      accepts: pageElement,
      describe: ({ label, description }) => ({ label, value: description }),
    },
    /**
     * In the toolbar of the canvas, beside each other. The first one that
     * isn't Texivora's own adds how it puts something on the page.
     */
    canvasTools: {
      label: 'In the toolbar of the canvas',
      accepts: z.strictObject({
        label: z.string().trim().min(1).max(30),
        view: view(canvasToolProps),
      }),
    },
    /**
     * In the inspector, below each other. Each element gets all of them, and a
     * section that is not for it draws nothing. The first one that isn't
     * Texivora's own adds how it reads and changes the element.
     */
    inspectorSections: {
      label: 'In the inspector',
      accepts: z.strictObject({
        label: z.string().trim().min(1).max(30),
        view: view(inspectorSectionProps),
      }),
    },
    /** At the top of the inspector. Only the workspace's owner sees them. */
    elementControls: {
      label: 'What the owner decides about an element',
      accepts: z.strictObject({
        view: view({
          ...elementProps,
          /** What an element is made of, for rules about some of it. */
          elementParts: z.array(
            z.strictObject({ name: z.string().min(1), label: z.string() }),
          ),
          /** Saves the element, so that a rule can be about it. */
          onBeforeChange: z.custom<() => Promise<void>>(
            (value) => typeof value === 'function',
          ),
        }),
      }),
    },
    /**
     * What plugins keep about a page, and where people change it. It is saved
     * in the page, so it is in its drafts and its earlier versions too.
     */
    pageSettings: {
      label: 'Settings of a page',
      accepts: z.strictObject({
        title: z.string().trim().min(1).max(30),
        /**
         * What the plugin keeps, each with a `title` and a `description` as
         * its `meta`, for reviews and for agents. All of them are optional.
         */
        values: z.custom<z.ZodObject>((value) => value instanceof z.ZodObject),
        /** The values that are the ID of an image in the library. */
        images: z.array(z.string()).optional(),
        view: view(pageSettingsProps),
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
