import type { McpServer } from '@modelcontextprotocol/server';
import {
  allowsActions,
  type CollectionField,
  type ComponentProp,
  draftActions,
  homePageId,
  type ItemValue,
  type ItemValues,
  isAppPart,
  itemEnvironment,
  pageRoleOf,
  pageSlug,
  pageVariables,
  partId,
  projectTheme,
  sizeClass,
  type Variable,
  type VariableScope,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { z } from 'zod';
import type { OperationCalls } from '../private/operations/calls';
import {
  convertedValues,
  joinedCollections,
} from '../services/draft-collection-changes';
import { joinedComponents } from '../services/draft-components';
import { joinedVariables, variableColumns } from '../services/draft-variables';
import { agentGuide, buildingGuide } from './guide';
import { elementsWithin, outlineDocument, variableSource } from './outline';
import type { AgentPermission } from './permissions';
import { answer, picture, projectInput, readOnly, refuse } from './tool';

type Listed = Awaited<ReturnType<OperationCalls['projects']['list']>>[number];
type Item = Awaited<ReturnType<OperationCalls['items']['get']>>;

const elementId = z
  .string()
  .max(64)
  .optional()
  .describe(
    'One element’s ID from the outline, to get it and everything inside it in full.',
  );
const onePage = projectInput.extend({
  appId: partId
    .optional()
    .describe('The ID of the page’s app, from read_project.'),
  draftId: z
    .uuid()
    .optional()
    .describe(
      'For a page in a draft: the draft’s ID, instead of appId. In a draft of changes to an app, that is any of its pages.',
    ),
  pageId: z.uuid().describe('The page’s ID, from read_project.'),
});
const pageInput = onePage.extend({ elementId });
const screenshotInput = onePage.extend({
  sizes: z
    .array(sizeClass)
    .min(1)
    .max(3)
    .optional()
    .describe(
      'The screens: a phone of 393 pixels wide (compact), a tablet of 834 (medium) and a laptop of 1280 (expanded). You get all three if you leave it out.',
    ),
  scheme: z
    .enum(['light', 'dark'])
    .optional()
    .describe(
      'Which colors to show, light if you leave it out. Only a theme whose colorScheme is system has both.',
    ),
  from: z
    .int()
    .min(0)
    .max(1_000_000)
    .optional()
    .describe(
      'Where to start, in pixels from the top. Only a long page needs it: where `to` is less than `height`, call again with that `to` and only those sizes.',
    ),
  item: pageSlug
    .optional()
    .describe(
      'For a page made for each item of a collection: the address of the item to show. Without it, you get the first one.',
    ),
  theme: projectTheme
    .optional()
    .describe(
      'A whole theme to see the page with, such as one you are about to propose. It is not kept.',
    ),
});
const componentInput = projectInput.extend({
  componentId: z.uuid().describe('The component’s ID, from read_project.'),
  draftId: z
    .uuid()
    .optional()
    .describe(
      'For a component of a draft, or one that the draft changes: the draft’s ID.',
    ),
  elementId,
});
const collectionInput = projectInput.extend({
  collectionId: z.uuid().describe('The collection’s ID, from read_project.'),
  draftId: z
    .uuid()
    .optional()
    .describe(
      'The ID of a draft, for a collection that it adds or to see one with its items as the draft changes them.',
    ),
  environment: itemEnvironment
    .default('live')
    .describe(
      'Which items to read: live ones are the real content, development ones are only for designing with.',
    ),
  search: z
    .string()
    .max(200)
    .optional()
    .describe('Only lists items with these words in their values.'),
  page: z
    .int()
    .min(1)
    .max(1000)
    .default(1)
    .describe('Which page of the list, from 1.'),
  itemId: z
    .uuid()
    .optional()
    .describe('One item’s ID from the list, to get all of its values in full.'),
});

/** How many items one answer lists. */
const listedItems = 20;
/** How much of a variable's query the outline of a project shows. */
const shownQuery = 200;
/** How much of an item's text the list shows. */
const shownValueText = 120;

const unknownProject = refuse(
  'There is no project with this ID that this person can design in. list_projects has the ones there are.',
);
const unknownElement = refuse(
  'There is no element with this ID here. Leave out elementId to see the ones there are.',
);

const noPlace = refuse(
  'Say where the page is: give its appId, or its draftId if it is in a draft.',
);

/** The projects the person can design in, the only ones an agent gets to see. */
export async function designedProjects(operations: OperationCalls) {
  const projects = await operations.projects.list();

  return projects.filter(({ actions }) =>
    allowsActions(actions, 'editor.editPages'),
  );
}

async function findProject(operations: OperationCalls, projectId: string) {
  const projects = await designedProjects(operations);

  return projects.find(({ id }) => id === projectId);
}

/** A project's collections, and the open backend that has them. */
async function readCollections(
  operations: OperationCalls,
  { id: projectId, parts }: Listed,
) {
  const backend = parts.find(
    ({ kind, archived }) => kind === 'backend' && !archived,
  );

  return backend
    ? {
        backend,
        collections: await operations.collections.list({
          projectId,
          partId: backend.id,
        }),
      }
    : { backend: undefined, collections: [] };
}

function fieldText(
  field: CollectionField,
  collections: readonly QueryCollection[],
) {
  const required = field.required ? ', required' : '';

  switch (field.type) {
    case 'choice':
      return `${field.name} (choice of ${field.options.join(', ')}${required})`;

    case 'reference': {
      const target = collections.find(({ id }) => id === field.collectionId);

      return `${field.name} (reference to ${target?.name ?? 'a deleted collection'}${required})`;
    }

    default:
      return `${field.name} (${field.type}${required})`;
  }
}

function propText({ name, kind }: ComponentProp) {
  return kind ? `${name} (${kind})` : name;
}

function scopeText({ project, apps, pages }: VariableScope) {
  return project ? 'every page' : { apps, pages };
}

function variableText(
  item: Variable,
  collections: readonly QueryCollection[],
  most = Number.POSITIVE_INFINITY,
) {
  const source = variableSource(item, collections);

  return {
    id: item.id,
    name: item.name,
    source: source.length > most ? `${source.slice(0, most)}…` : source,
  };
}

/** A variable in full, with its columns and what fills in its query. */
function fullVariable(item: Variable, collections: readonly QueryCollection[]) {
  const inputs = item.source.type === 'query' ? item.source.inputs : {};

  return {
    ...variableText(item, collections),
    inputs: Object.keys(inputs).length > 0 ? inputs : undefined,
    columns: variableColumns(item, collections),
  };
}

/** An app with its pages. Only websites have addresses. */
async function readApp(
  operations: OperationCalls,
  projectId: string,
  { id, name, kind }: Listed['parts'][number],
) {
  const pages = await operations.pages.list({ projectId, partId: id });
  const home = homePageId(pages, id);

  function address(page: (typeof pages)[number]) {
    if (kind !== 'web' || pageRoleOf(page.slug)) {
      return undefined;
    }

    if (page.id === home) {
      return '/';
    }

    // One without an address gets it from its name when it is published.
    return page.slug ? `/${page.slug}` : undefined;
  }

  return {
    id,
    name,
    kind,
    pages: pages.map((page) => ({
      id: page.id,
      name: page.name,
      address: address(page),
      role: pageRoleOf(page.slug),
    })),
  };
}

/** Where a page is: in an app of the project, or in a draft. */
type PagePlace = {
  projectId: string;
  pageId: string;
  appId: string | undefined;
  draftId: string | undefined;
};

/** What a saved page finds in a draft. */
const noContents = {
  components: [],
  collections: [],
  variables: [],
  removed: [],
};

async function readPage(
  { appDrafts, pages }: OperationCalls,
  { projectId, pageId, appId = '', draftId }: PagePlace,
) {
  if (draftId) {
    return appDrafts.readPage({ projectId, draftId, pageId });
  }

  const page = await pages.get({ projectId, partId: appId, pageId });

  return { ...page, drafted: noContents };
}

function photographPage(
  { appDrafts, pages }: OperationCalls,
  { projectId, pageId, appId = '', draftId }: PagePlace,
  options: Omit<z.infer<typeof screenshotInput>, keyof PagePlace>,
) {
  return draftId
    ? appDrafts.photographPage({ projectId, draftId, pageId, ...options })
    : pages.photograph({ projectId, partId: appId, pageId, ...options });
}

/** An item's values by the names of their fields. */
function namedValues(
  fields: readonly CollectionField[],
  values: ItemValues | null,
  show: (value: ItemValue, field: CollectionField) => unknown = (value) =>
    value,
) {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const value = values?.[field.id];

      return value === undefined ? [] : [[field.name, show(value, field)]];
    }),
  );
}

/** Whether an item's values differ from its published ones. */
function hasOtherValues({ draft, published }: Item) {
  return (
    draft !== null &&
    published !== null &&
    JSON.stringify(draft) !== JSON.stringify(published)
  );
}

function itemStatus(item: Item) {
  if (item.environment === 'development') {
    return undefined;
  }

  if (item.publishedRevision === null) {
    return 'not published';
  }

  // An edit can also change only the item's address.
  return item.publishedRevision === item.revision
    ? 'published'
    : 'published, edited since';
}

/** A value as a list shows it: short, with the title of an item it names. */
function shownValue(
  value: ItemValue,
  { type }: CollectionField,
  titles: Readonly<Record<string, string>>,
) {
  if (typeof value !== 'string') {
    return value;
  }

  if (type === 'reference') {
    return { id: value, title: titles[value] };
  }

  return value.length > shownValueText
    ? `${value.slice(0, shownValueText)}… (${value.length} characters)`
    : value;
}

type DraftedCollection = Awaited<
  ReturnType<OperationCalls['appDrafts']['readCollection']>
>;
type DraftedItem = DraftedCollection['items'][number];

/** An item as a draft has it, with all of its values. */
function fullDraftedItem(
  fields: readonly CollectionField[],
  { id, slug, revision, published, base, values }: DraftedItem,
) {
  return {
    id,
    address: slug,
    revision,
    status: draftedStatus({ published, base }),
    values: namedValues(fields, values),
  };
}

/** An item of a draft as a list shows it, with long values cut. */
function listedDraftedItem(
  fields: readonly CollectionField[],
  { id, slug, published, base, values }: DraftedItem,
) {
  return {
    id,
    address: slug,
    status: draftedStatus({ published, base }),
    values: namedValues(fields, values, (value, field) =>
      shownValue(value, field, {}),
    ),
  };
}

function draftedStatus({
  published,
  base,
}: Pick<DraftedItem, 'published' | 'base'>) {
  const change =
    base === undefined ? 'new in this draft' : 'changed in this draft';

  return published ? change : `${change}, not published`;
}

/** A collection that only a draft has, which gives all of its items at once. */
function draftedCollection(
  { id, name, slug, revision, fields, items }: DraftedCollection,
  {
    search = '',
    page,
  }: Pick<z.infer<typeof collectionInput>, 'search' | 'page'>,
) {
  const found = items.filter(({ slug: address, values }) =>
    `${address} ${JSON.stringify(values)}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return answer({
    id,
    name,
    address: slug,
    revision,
    fields,
    total: found.length,
    page,
    items: found
      .slice((page - 1) * listedItems, page * listedItems)
      .map((item) => listedDraftedItem(fields, item)),
  });
}

/** Tools that describe a project, so an agent reads only what it needs. */
export function registerReadTools(
  server: McpServer,
  operations: OperationCalls,
  permissions: AgentPermission[],
) {
  const builds = permissions.includes('drafts:write');

  server.registerTool(
    'read_guide',
    {
      title: 'Read the guide',
      description:
        'Explains how Texivora works: pages and elements, layout, small screens, theme tokens, components and props, data, and how to build an app. Read it once before you describe, plan or build pages.',
      inputSchema: z.strictObject({}),
      annotations: readOnly,
    },
    () => ({
      content: [
        {
          type: 'text',
          text: builds ? agentGuide + buildingGuide : agentGuide,
        },
      ],
    }),
  );

  server.registerTool(
    'read_project',
    {
      title: 'Read a project',
      description:
        'Outlines what a project holds: its apps with their pages, its collections with their fields, its components with their props, the variables pages get data from, and the drafts this person has not decided on: new apps, and with an appId, changes to that app. It has the IDs that the other tools need. A page without an address gets one when the site is published.',
      inputSchema: projectInput,
      annotations: readOnly,
    },
    async ({ projectId }) => {
      const project = await findProject(operations, projectId);

      if (!project) {
        return unknownProject;
      }

      const [apps, { collections }, { components }, { variables }, drafts] =
        await Promise.all([
          Promise.all(
            project.parts
              .filter(({ kind, archived }) => isAppPart(kind) && !archived)
              .map((part) => readApp(operations, projectId, part)),
          ),
          readCollections(operations, project),
          operations.components.get({ projectId }),
          operations.variables.get({ projectId }),
          // Only those who can change all that a draft can have any.
          allowsActions(project.actions, draftActions)
            ? operations.appDrafts.list({ projectId })
            : [],
        ]);

      return answer({
        id: project.id,
        name: project.name,
        description: project.description,
        apps,
        collections: collections.map(({ id, name, slug, fields }) => ({
          id,
          name,
          address: slug,
          fields: fields.map((field) => fieldText(field, collections)),
        })),
        components: components.components.map(({ id, name, scope, props }) => ({
          id,
          name,
          apps: scope.apps,
          props: props.map(propText),
        })),
        variables: variables.variables.map((item) => ({
          ...variableText(item, collections, shownQuery),
          offeredOn: scopeText(item.scope),
        })),
        drafts,
      });
    },
  );

  server.registerTool(
    'read_page',
    {
      title: 'Read a page',
      description:
        'Outlines a saved page, or one in a draft: its details, the variables it can use, and a line for each element. Give an elementId to get that element and everything inside it in full. read_guide explains the outline.',
      inputSchema: pageInput,
      annotations: readOnly,
    },
    async ({ projectId, appId, draftId, pageId, elementId }) => {
      const project = await findProject(operations, projectId);

      if (!project) {
        return unknownProject;
      }

      if (!appId && !draftId) {
        return noPlace;
      }

      const page = await readPage(operations, {
        projectId,
        appId,
        draftId,
        pageId,
      });
      const { id, name, revision, document } = page;

      if (elementId) {
        const elements = elementsWithin(document, elementId);

        return elements.length > 0
          ? answer({ id, name, revision, elements })
          : unknownElement;
      }

      const { drafted } = page;
      const [saved, { components }, { variables }] = await Promise.all([
        readCollections(operations, project),
        operations.components.get({ projectId }),
        operations.variables.get({ projectId }),
      ]);
      const collections = joinedCollections(
        saved.collections,
        drafted.collections,
        drafted.removed,
      );
      const joined = {
        ...variables,
        variables: joinedVariables(
          variables.variables,
          drafted.variables,
          drafted.removed,
        ),
      };
      const itemsOf = collections.find((item) => item.id === document.itemsOf);

      return answer(
        {
          id,
          name,
          revision,
          title: page.title || undefined,
          description: page.description || undefined,
          role: document.role,
          itemsOf: itemsOf && { id: itemsOf.id, name: itemsOf.name },
          adapt: document.adapt ?? true,
          variables: pageVariables(joined, { id, partId: page.partId }).map(
            (item) => fullVariable(item, collections),
          ),
        },
        outlineDocument(document, {
          components: joinedComponents(
            components.components,
            drafted.components,
            drafted.removed,
          ),
          variables: joined.variables,
          collections,
        }),
      );
    },
  );

  server.registerTool(
    'take_screenshot',
    {
      title: 'Take screenshots',
      description:
        'Shows a saved page, or one in a draft, on a phone, a tablet and a laptop, with its published content, as visitors would see it if the site were published now. For each, it also lists what to look at: a page that scrolls sideways, text that is cut off, runs out of its box or is on top of other text, and text that is hard to read. The IDs in it are those of read_page. Ask for every size you need in one call, because calls are limited: a second one can take 20 seconds longer, and a person only has so many in an hour.',
      inputSchema: screenshotInput,
      annotations: readOnly,
    },
    async ({ projectId, appId, draftId, pageId, ...options }) => {
      if (!(await findProject(operations, projectId))) {
        return unknownProject;
      }

      if (!appId && !draftId) {
        return noPlace;
      }

      const { screenshots, ...page } = await photographPage(
        operations,
        { projectId, appId, draftId, pageId },
        options,
      );

      return {
        content: [
          ...answer(page).content,
          ...screenshots.flatMap(({ image, ...details }) => [
            ...answer(details).content,
            picture(image),
          ]),
        ],
      };
    },
  );

  server.registerTool(
    'read_component',
    {
      title: 'Read a component',
      description:
        'Outlines a component: its props with their defaults, and a line for each element of its design. Give an elementId to get that element and everything inside it in full. read_guide explains the outline.',
      inputSchema: componentInput,
      annotations: readOnly,
    },
    async ({ projectId, componentId, draftId, elementId }) => {
      const project = await findProject(operations, projectId);

      if (!project) {
        return unknownProject;
      }

      const [saved, drafted] = await Promise.all([
        operations.components.get({ projectId }),
        draftId
          ? operations.appDrafts.readContents({ projectId, draftId })
          : noContents,
      ]);
      const components = joinedComponents(
        saved.components.components,
        drafted.components,
        drafted.removed,
      );
      const component = components.find(({ id }) => id === componentId);

      if (!component) {
        return refuse(
          'This project has no component with this ID. read_project has the ones there are.',
        );
      }

      const { id, name, scope, props, design } = component;
      const revision =
        drafted.components.find((item) => item.id === id)?.revision ??
        // The project's components share one revision.
        saved.revision;

      if (elementId) {
        const elements = elementsWithin(design, elementId);

        return elements.length > 0
          ? answer({ id, name, revision, elements })
          : unknownElement;
      }

      const [{ collections }, { variables }] = await Promise.all([
        readCollections(operations, project),
        operations.variables.get({ projectId }),
      ]);

      return answer(
        { id, name, revision, apps: scope.apps, props },
        outlineDocument(design, {
          components,
          variables: joinedVariables(
            variables.variables,
            drafted.variables,
            drafted.removed,
          ),
          collections: joinedCollections(
            collections,
            drafted.collections,
            drafted.removed,
          ),
          props,
        }),
      );
    },
  );

  server.registerTool(
    'read_collection',
    {
      title: 'Read a collection',
      description:
        'Reads a collection’s fields and lists its items, 20 at a time, with long texts cut. Give an itemId to get one item’s values in full.',
      inputSchema: collectionInput,
      annotations: readOnly,
    },
    async ({ draftId, ...input }) => {
      const { projectId, collectionId, environment, search, page, itemId } =
        input;

      const project = await findProject(operations, projectId);

      if (!project) {
        return unknownProject;
      }

      const drafted = draftId
        ? await operations.appDrafts.readCollection({
            projectId,
            draftId,
            collectionId,
          })
        : undefined;
      // A draft changes live items. Those for designing can have the same IDs.
      const draftedItem =
        drafted?.isNew || environment === 'live'
          ? drafted?.items.find(({ id }) => id === itemId)
          : undefined;

      if (drafted && draftedItem) {
        return answer(fullDraftedItem(drafted.fields, draftedItem));
      }

      if (drafted?.isNew) {
        return itemId
          ? refuse('This collection has no item with this ID.')
          : draftedCollection(drafted, input);
      }

      const { backend, collections } = await readCollections(
        operations,
        project,
      );
      const collection = collections.find(({ id }) => id === collectionId);

      if (!backend || !collection) {
        return refuse(
          'This project has no collection with this ID. read_project has the ones there are.',
        );
      }

      const { id, name, slug, fields } = drafted ?? collection;
      const revision = drafted?.revision ?? collection.revision;
      // A draft can change the fields, and saved items have the old ones.
      const valuesOf = (values: ItemValues | null) =>
        values && convertedValues(fields, collection.fields, values);
      const place = {
        projectId,
        partId: backend.id,
        collectionId,
        environment,
      };

      if (itemId) {
        const item = await operations.items.get({ ...place, itemId });

        return answer({
          id: item.id,
          address: item.slug,
          revision: item.revision,
          status: itemStatus(item),
          values: namedValues(fields, valuesOf(item.draft ?? item.published)),
          publishedValues: hasOtherValues(item)
            ? namedValues(fields, valuesOf(item.published))
            : undefined,
        });
      }

      const listed = await operations.items.list({
        ...place,
        search,
        page,
        pageSize: listedItems,
      });

      return answer({
        id,
        name,
        address: slug,
        revision,
        fields,
        environment,
        total: listed.total,
        page,
        items: listed.items.map((item) => {
          const changed =
            environment === 'live' &&
            drafted?.items.find(({ id: itsId }) => itsId === item.id);

          return changed
            ? listedDraftedItem(fields, changed)
            : {
                id: item.id,
                address: item.slug,
                status:
                  environment === 'live' &&
                  drafted?.removedIds.includes(item.id)
                    ? 'deleted by this draft'
                    : itemStatus(item),
                values: namedValues(
                  fields,
                  valuesOf(item.draft ?? item.published),
                  (value, field) => shownValue(value, field, listed.referenced),
                ),
              };
        }),
        // They have no place in the project's list yet.
        newItems: drafted?.items
          .filter(({ base }) => base === undefined)
          .map((item) => listedDraftedItem(fields, item)),
      });
    },
  );
}
