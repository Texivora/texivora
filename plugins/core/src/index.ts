import { defineFeaturePlugin } from '@texivora/define-plugin';
import { answeredBy, file, view } from '@texivora/plugin-sdk';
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

/** What people and agents call a value that an agent gives to a tool. */
export const toolInput = z
  .string()
  .regex(/^[a-z][a-z\d_]*$/i, 'Use letters, digits and underscores.')
  .max(40, 'Use up to 40 characters.');

/** File groups and filename extensions accepted by one tool input. */
export const allowedToolFiles = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, 'Use up to 200 characters for allowed files.')
  .refine(
    (value) =>
      value === '' ||
      value
        .split(',')
        .every((part) =>
          /^(?:application\/pdf|image\/\*|text\/\*|\.[a-z\d][a-z\d._+-]*)$/.test(
            part.trim(),
          ),
        ),
    'Separate file types or extensions with commas, for example application/pdf, image/*, text/*, .tex.',
  );

/** The same selection has the same rules in any order. */
export function toolFileTypes(allowedFiles: string | undefined) {
  return [
    ...new Set(
      allowedFiles
        ?.split(',')
        .map((type) => type.trim())
        .filter(Boolean),
    ),
  ].sort();
}

/** Where a step of a tool gets one of its values from. */
export const toolValue = z.discriminatedUnion('from', [
  z.strictObject({
    from: z.literal('fixed'),
    value: z.union([z.string(), z.number(), z.boolean()]),
  }),
  /** Two that have the same name are one value, which the agent gives once. */
  z.strictObject({
    from: z.literal('agent'),
    name: toolInput,
    description: z.string().trim().max(300).optional(),
    allowedFiles: allowedToolFiles.optional(),
  }),
  /** What an earlier step gave, or one field of that. */
  z.strictObject({
    from: z.literal('step'),
    step: z.string().min(1),
    field: z.string().min(1).optional(),
  }),
]);
export type ToolValue = z.infer<typeof toolValue>;

/** One query or action of a plugin that a tool uses. */
export const toolStep = z.strictObject({
  id: z.string().min(1).max(100),
  pluginId: z.string().min(1).max(100),
  kind: z.enum(['query', 'action']),
  name: z.string().min(1).max(100),
  /** By the names that the query or action gives them. */
  values: z.record(z.string(), toolValue),
});
export type ToolStep = z.infer<typeof toolStep>;

/**
 * What a tool does, in order. What it changes is saved together at the end, so
 * it looks things up before that.
 */
export const toolSteps = z
  .array(toolStep)
  .min(1, 'Add a step.')
  .max(10)
  .superRefine((steps, { addIssue }) => {
    const firstChange = steps.findIndex(({ kind }) => kind === 'action');
    const inputFiles = new Map<string, string>();

    // Later steps find what an earlier one gave by its ID.
    if (new Set(steps.map(({ id }) => id)).size < steps.length) {
      addIssue({ code: 'custom', message: 'Two steps have the same ID.' });
    }

    for (const [index, { kind, values }] of steps.entries()) {
      for (const value of Object.values(values)) {
        if (value.from !== 'agent') {
          continue;
        }

        const allowed = toolFileTypes(value.allowedFiles).join(',');
        const previous = inputFiles.get(value.name);

        if (previous !== undefined && previous !== allowed) {
          addIssue({
            code: 'custom',
            message: `Use the same allowed files everywhere “${value.name}” is used, or give each input its own name.`,
          });
          break;
        }

        inputFiles.set(value.name, allowed);
      }

      if (kind === 'query' && firstChange >= 0 && firstChange < index) {
        addIssue({
          code: 'custom',
          message: `Step ${index + 1} looks something up after step ${firstChange + 1} changed something. Put it before that.`,
        });
      }

      const isLost = Object.values(values).some(
        (value) =>
          value.from === 'step' &&
          !steps.slice(0, index).some(({ id }) => id === value.step),
      );

      if (isLost) {
        addIssue({
          code: 'custom',
          message: `Step ${index + 1} uses a step that is not there any more. Choose where its values come from.`,
        });
      }
    }
  });

/** What agents call a tool with this name, which takes only plain letters. */
export function toolNameOf(title: string) {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[^a-z\d]+/g, '_')
    .replaceAll(/^_+|_+$/g, '')
    .slice(0, 50);
}

/** Something that agents can do in one project, one step after the other. */
export const agentTool = z.strictObject({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1, 'Give it a name.').max(60),
  /** Tells an agent what it does, and when to use it. */
  description: z
    .string()
    .trim()
    .min(1, 'Say what it does, so that agents know when to use it.')
    .max(1000),
  /** `toolSteps` checks more, for a tool that someone saves. */
  steps: z.array(toolStep),
  /** Whether someone has to accept what an agent does with it first. */
  waits: z.boolean(),
});
export type AgentTool = z.infer<typeof agentTool>;

const jsonSchema = z.record(z.string(), z.unknown());

/** A query or an action that a step can use, with its JSON Schemas. */
export const toolPart = z.strictObject({
  kind: toolStep.shape.kind,
  name: z.string(),
  label: z.string(),
  /** Without it, it takes nothing. */
  input: jsonSchema.optional(),
  output: jsonSchema.optional(),
});
export type ToolPart = z.infer<typeof toolPart>;

/** What there is to make tools with, for one person in a project. */
export const toolParts = z.strictObject({
  /** Where agents connect to use the tools of the project. */
  address: z.string(),
  plugins: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      parts: z.array(toolPart),
    }),
  ),
});
export type ToolParts = z.infer<typeof toolParts>;

/** What an agent wants to do with a tool that waits for someone. */
export const waitingCall = z.strictObject({
  id: z.string(),
  /** What the tool is called. */
  title: z.string(),
  agent: z.string(),
  /** Whose agent it is. */
  person: z.string(),
  askedAt: z.number().int(),
  /** Why nobody can accept it, such as a tool that does something else now. */
  problem: z.string().optional(),
  /** What says what someone looked at. Without a problem, it is there. */
  seen: z.string().optional(),
  steps: z.array(
    z.strictObject({
      label: z.string(),
      values: z.array(
        z.strictObject({
          label: z.string(),
          value: z.string(),
          /** Where to get it, for a file. */
          address: z.string().optional(),
        }),
      ),
    }),
  ),
});
export type WaitingCall = z.infer<typeof waitingCall>;

export const discardCallInput = waitingCall.pick({ id: true });
export const acceptCallInput = discardCallInput.extend({ seen: z.string() });

/**
 * A field whose value someone chooses from what a query of its plugin gives,
 * such as a file by its name. It goes in the `meta` of the field's schema.
 */
export const chosenFrom = z.strictObject({
  /** A query without input, which gives a list. */
  query: z.string(),
  /** The fields of each that hold the value, and what people see. */
  value: z.string(),
  label: z.string(),
});

export const toolChoicesInput = z.strictObject({
  pluginId: z.string(),
  from: chosenFrom,
});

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

/** What can make a PDF of a LaTeX document, which some are written for. */
export const latexEngine = z.enum(['pdflatex', 'xelatex', 'lualatex']);
export type LatexEngine = z.infer<typeof latexEngine>;

/** A collection of a project, with what each of its items has. */
export const projectCollection = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  fields: z.array(
    z.strictObject({
      name: z.string(),
      /** Such as `text`, `date` or `image`. */
      type: z.string(),
      isRequired: z.boolean(),
      /** What there is to choose from, for a choice. */
      options: z.array(z.string()).optional(),
    }),
  ),
});

/** By the names of the fields. */
const itemValues = z.record(z.string(), z.unknown());

/** One item of a collection, as sites show it or as it is about to be. */
export const collectionItem = z.strictObject({
  id: z.string().min(1),
  title: z.string(),
  /** The last part of its address. */
  address: z.string(),
  isPublished: z.boolean(),
  values: itemValues,
});

/** The most items that come at once. */
export const itemsAtOnce = 100;

export const itemsPage = z.strictObject({
  items: z.array(collectionItem),
  /** How many there are on all pages. */
  total: z.int(),
});

export const itemsInput = z.strictObject({
  collection: projectCollection.shape.id,
  /** Only those that have this in one of their texts. */
  search: z.string().max(200).optional(),
  /** The first one without it. Each has up to `itemsAtOnce`. */
  page: z.int().min(1).optional(),
});

export const newItemInput = z.strictObject({
  collection: projectCollection.shape.id,
  values: itemValues,
  /** Whether sites show it at once. */
  isPublished: z.boolean(),
});

/** Only the values that change. A null empties one. */
export const changedItemInput = newItemInput.extend({
  /** Its ID or its address. */
  item: z.string().min(1).max(200),
});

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
    /** Asked for a project whenever an agent uses the tools of that. */
    agentTools: {
      label: 'Tools for agents',
      accepts: z.strictObject({
        lists: answeredBy({ output: z.array(agentTool) }),
        /** The screen that shows them, and what waits for someone. */
        screen: z.string().min(1),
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
    /**
     * Only for the server of a plugin. It opens the PDF at once, as nothing
     * keeps that.
     */
    makePdf: {
      label: 'Make a PDF of LaTeX',
      input: z.strictObject({
        latex: z.string().min(1),
        engine: latexEngine,
      }),
      output: z.strictObject({ pdf: file() }),
    },
    /**
     * A page of the public internet, only for a query that the core asks, as
     * that keeps the answer. `address` is where it led.
     */
    webPage: {
      label: 'Read a page of the internet',
      input: z.strictObject({ address: z.url().max(2000) }),
      output: z.strictObject({ address: z.string(), html: z.string() }),
    },
    /** Also only for such a query. The project has the image while it answers. */
    webImage: {
      label: 'Use an image of the internet',
      input: z.strictObject({ address: z.url().max(2000) }),
      output: z.strictObject({ image: z.string().min(1) }),
    },
    /** These are for the server of a plugin too. */
    collections: {
      label: 'See collections',
      output: z.array(projectCollection),
    },
    items: {
      label: 'See the items of collections',
      input: itemsInput,
      output: itemsPage,
    },
    /** Only for the project that a plugin is drawn in. */
    toolParts: {
      label: 'See what tools can do',
      output: toolParts,
    },
    toolChoices: {
      label: 'See what a tool can use',
      input: toolChoicesInput,
      output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
    },
    /** What agents want to do in the project with tools that wait. */
    waitingCalls: {
      label: 'See what waits for someone',
      output: z.array(waitingCall),
    },
  },
  actions: {
    notify: {
      label: 'Say what happened',
      input: news,
      browser: true,
    },
    /** Only for the server of a plugin, as whoever asked that one. */
    addItem: {
      label: 'Add items to collections',
      input: newItemInput,
      output: collectionItem,
    },
    changeItem: {
      label: 'Change the items of collections',
      input: changedItemInput,
      output: collectionItem,
    },
    /** Does what an agent asked for, as whoever accepts what they saw. */
    acceptCall: { label: 'Accept what waits', input: acceptCallInput },
    discardCall: { label: 'Discard what waits', input: discardCallInput },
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
