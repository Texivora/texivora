import { pageValues } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { answeredBy, settingChangeSchema, view } from '@texivora/plugin-sdk';
import { projectImages } from '@texivora/workspace-plugin';
import type { ReactNode } from 'react';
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

/** A value as data holds it, with the type of its field, such as `image`. */
export type SourceCell = {
  value: string | number | boolean | null;
  type: string;
};

/** What a value is read from: a field, a prop, another plugin or itself. */
export type SourceValue = Readonly<Record<string, unknown>>;
export type SourceInputs = Readonly<Record<string, SourceValue>>;

/** What a plugin has a page keep for one of its values. */
export type ChosenSource = { inputs: SourceInputs; settings: unknown };

function isFunction(value: unknown) {
  return typeof value === 'function';
}

/** What the settings of a value get that a plugin gives. */
export const valueSourceProps = {
  /** The values that it looks at, by the names that the plugin gave them. */
  inputs: z.custom<SourceInputs>(
    (value) => typeof value === 'object' && value !== null,
  ),
  /** What the page has of it, or nothing for a new one. */
  settings: z.unknown().optional(),
  /** What it has to be, or nothing where any value will do. */
  shows: z.enum(['text', 'number', 'switch', 'choice', 'image']).optional(),
  /** Puts it on the page. Someone can undo each time. */
  onChange: z.custom<(chosen: ChosenSource) => void>(isFunction),
  /** What people call a value. */
  valueName: z.custom<(value: SourceValue) => string>(isFunction),
  /** Draws a button that chooses a value from the page's data. */
  valuePicker:
    z.custom<
      (options: {
        children: ReactNode;
        /** What is chosen now, to change what another plugin has of it. */
        value?: SourceValue | undefined;
        /** Offers only values that can be shown here. */
        isResult?: boolean;
        onPick: (value: SourceValue) => void;
      }) => ReactNode
    >(isFunction),
  /** Draws what sets a value here, as without data. */
  ownValue:
    z.custom<
      (options: {
        value: SourceValue | undefined;
        onChange: (value: SourceValue | undefined) => void;
      }) => ReactNode
    >(isFunction),
};
export type ValueSourceProps = z.infer<z.ZodObject<typeof valueSourceProps>>;

/** What someone asks that only the server of a plugin can find out. */
export const sourceQuestion = z.strictObject({
  question: z.string().min(1).max(2000),
});

export const valueSourcePlace = z.strictObject({
  /** What people choose it by, such as `Conditions`. */
  label: z.string().trim().min(1).max(30),
  /** One or two sentences on what it gives. */
  description: z.string().trim().min(1).max(300),
  /** Checks what the page keeps for it. */
  settings: z.custom<z.ZodType>((value) => value instanceof z.ZodType),
  /**
   * Gives the value, or nothing. It runs in Studio and when a site is made, so
   * the same settings, values and answers have to give the same every time.
   */
  give: z.custom<
    (given: {
      settings: unknown;
      /** Reads one of its inputs. */
      read: (name: string) => SourceCell | undefined;
      /**
       * What `asks` answered, or nothing as long as it isn't known. Then this
       * runs again once it is.
       */
      ask: (question: string) => unknown;
    }) => SourceCell | undefined
  >(isFunction),
  /**
   * The names of the inputs that it can give as they are. The others it only
   * looks at, so those can be of any type.
   */
  passes: z.custom<(settings: unknown) => string[]>(isFunction).optional(),
  /**
   * Finds out what `give` asks, on the server. Answers are kept as JSON, so
   * sites don't wait for it, and everyone sees the same.
   */
  asks: answeredBy({ input: sourceQuestion, output: z.unknown() }).optional(),
  /** What to call it with these settings, such as `Preview image`. */
  nameOf: z.custom<(settings: unknown) => string>(isFunction).optional(),
  /**
   * Whether its view is small enough for a menu. Other plugins can then have
   * people choose this value as one of theirs.
   */
  isSmall: z.boolean().optional(),
  /**
   * What the page has as soon as someone chooses it, from the value that showed
   * before. Without it, the page waits for what they set up.
   */
  start: z
    .custom<(current: SourceValue) => ChosenSource | undefined>(isFunction)
    .optional(),
  /** Where people set it up, in a panel below the page that changes with it. */
  view: view(valueSourceProps),
});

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
     * Where the values of elements can come from, besides fields and props.
     * The page keeps the plugin, its settings and what it looks at.
     */
    values: {
      label: 'Where values come from',
      accepts: valueSourcePlace,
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
