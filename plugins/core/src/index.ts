import { defineFeaturePlugin } from '@texivora/define-plugin';
import { answeredBy, view } from '@texivora/plugin-sdk';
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

/** One thing in a project that someone can't do an action to. */
export const limit = z.strictObject({
  action: actionName,
  /** What it is about, from the outside in, such as a page and an element. */
  target: z.array(z.string().min(1).max(100)).min(1).max(5),
  /**
   * The parts of it, by the names that the plugin of the action gives them.
   * Without any, it is about all of it.
   */
  parts: z.array(z.string().min(1).max(40)).max(50),
});

/** What they can do in one project: everything or nothing, `except` for these. */
export const projectAccess = z.strictObject({
  projectId: z.string().min(1),
  startsWith: z.enum(['everything', 'nothing']),
  except: z.array(actionName),
  /** What they can't do to one thing, though they can to others. */
  limits: z.array(limit),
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

/** What a plugin keeps about a page, by names of its own. */
export const pageValues = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean()]),
);

/** One site of a project, as the project describes it. */
export const describedSite = z.strictObject({
  appId: z.string().min(1),
  name: z.string(),
  description: z.string(),
  /** Those that have something of the plugin that is asked. */
  pages: z.array(z.strictObject({ id: z.string().min(1), values: pageValues })),
});

/** What a page shows elsewhere in place of what its site does. */
export const pageHead = z.strictObject({
  title: z.string().min(1).max(100).optional(),
  description: z.string().min(1).max(300).optional(),
  /** The image that goes with links to it, by its ID in the library. */
  image: z.string().min(1).optional(),
});

/**
 * What browsers, search engines and links show of a site. Only values, as the
 * core writes the page. What is left out stays as the project has it.
 */
export const siteHead = pageHead.extend({
  /** The image for browser tabs. */
  icon: z.string().min(1).optional(),
  /** Whether search engines may list it. */
  isListed: z.boolean().optional(),
  /** Its pages that show something else, by their ID. */
  pages: z.record(z.string(), pageHead).optional(),
});

/** One file of a font, for some of its characters in some of its weights. */
export const fontFace = z.strictObject({
  /** What the plugin got when it saved the file, which is WOFF2. */
  file: z.string().min(1),
  style: z.enum(['normal', 'italic']),
  /** One weight, or the lightest and the heaviest, such as `100 900`. */
  weight: z.string().min(1),
  /** The characters in it, as CSS writes them. Without it, it has all. */
  characters: z.string().optional(),
});
export type FontFace = z.infer<typeof fontFace>;

/** A font for the text of a project. */
export const font = z.strictObject({
  /**
   * What text stores: its name, and what draws the text without it, such as
   * `Lora, serif`.
   */
  family: z.string().min(1).max(100),
  /** What people see. */
  name: z.string().min(1).max(100),
  /** What has to come with its files wherever they are copied. */
  license: z.string(),
  /** Without any, the device of a visitor has it, or something like it. */
  faces: z.array(fontFace),
  /** One that is not offered any more still draws the text that uses it. */
  isOffered: z.boolean(),
});
export type Font = z.infer<typeof font>;

export const refreshInput = z.strictObject({
  /** Goes on when some changes could not be saved. */
  evenUnsaved: z.boolean(),
});

/** Something that happened, for whoever did it. */
export const news = z.strictObject({
  /** Another one with the same ID takes its place. */
  id: z.string().min(1).optional(),
  type: z.enum(['info', 'success', 'warning', 'error']),
  title: z.string().min(1),
  description: z.string().optional(),
});

/** News while it shows. */
export const notice = news.extend({
  id: z.string().min(1),
  /** For how many seconds, unless someone closes it before. */
  stays: z.union([z.number().positive(), z.literal('until-closed')]),
  /** Whether `content` has more than its description. */
  hasContent: z.boolean(),
});
export type Notice = z.infer<typeof notice>;

export const closeNoticeInput = notice.pick({ id: true });

/** What every app has, for the plugins that decide how it works. */
export const core = defineFeaturePlugin({
  name: 'Core',
  components: {
    /** The page that someone is on, for a layout to put somewhere. */
    page: {},
  },
  placeholders: {
    /**
     * All of what someone sees. A layout fills it, and has the `page` in it.
     * Of several, the first one does.
     */
    screen: {
      label: 'The empty screen',
      accepts: z.strictObject({ view: view() }),
    },
    /**
     * Where someone sees what happened, over every page. Of several, the first
     * one does it. It has to say when it closes one, with `closeNotice`.
     */
    notices: {
      label: 'What happened',
      accepts: z.strictObject({
        view: view({
          /** Oldest first. */
          notices: z.array(notice),
          /** What is in the one with this ID, such as buttons. */
          content: view({ id: z.string() }),
        }),
      }),
    },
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
    /**
     * Asked for a site whenever it is published. Of each value, the first
     * plugin that gives one decides.
     */
    head: {
      label: 'What browsers and search engines see of a site',
      accepts: z.strictObject({
        describes: answeredBy({ input: describedSite, output: siteHead }),
      }),
    },
    /**
     * Asked for a project, in Studio and whenever something of it is drawn. Of
     * several with the same family, the first one counts.
     */
    fonts: {
      label: 'Fonts that text can use',
      accepts: z.strictObject({
        lists: answeredBy({ output: z.array(font) }),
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
    notify: {
      label: 'Say what happened',
      input: news,
      browser: true,
    },
    closeNotice: {
      label: 'Close what says what happened',
      input: closeNoticeInput,
      browser: true,
    },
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
