import { z } from 'zod';

/**
 * A project's variables: the data its pages show. Each comes from a query
 * over the project's collections, a fixed value or a URL parameter, and is
 * offered to the pages its scope reaches. The project keeps one document
 * of them, saved in revisions as its theme is.
 */

/** The variables document version Studio saves. */
export const variablesDocumentVersion = 1;

/** The most variables a project has. */
export const maximumVariables = 200;

/** A variable's ID, which links name it by, so renaming never breaks one. */
export const variableId = z.uuid();

/**
 * What a variable is called where people pick it, in plain words such as
 * `All posts`: up to 40 letters, digits, spaces, hyphens and underscores,
 * starting with a letter.
 */
export const variableName = z
  .string()
  .trim()
  .regex(
    /^\p{L}[\p{L}\p{N} _-]{0,39}$/u,
    'Name a variable with up to 40 letters, digits, spaces, hyphens and underscores, starting with a letter.',
  );

/**
 * The key a variable's name gives it where it is typed, as in
 * `all_posts.title`: lowercase, with every run of other characters as one
 * underscore. Two variables of a project never share a key.
 */
export function variableKey(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, '_')
    .replaceAll(/^_+|_+$/g, '');
}

/**
 * The pages a variable is offered on: every page of the project, every
 * page of some apps, including pages added later, and some pages.
 */
export const variableScope = z
  .object({
    project: z.boolean(),
    apps: z.array(z.uuid()).max(50),
    pages: z.array(z.uuid()).max(200),
  })
  .strict();

/** A query's named parameter, as in `:slug`. */
const parameterName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/);

/** A value a variable or one of its inputs is fixed to. */
const fixedValue = z.union([
  z.string().max(2000),
  z.number().finite(),
  z.boolean(),
]);

/**
 * Where a query's parameter gets its value: a fixed value, or a parameter of
 * the page's address, with a sample that the canvas shows while designing.
 */
export const variableInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('value'), value: fixedValue }).strict(),
  z
    .object({
      type: z.enum(['path', 'search']),
      name: parameterName,
      sample: z.string().max(1000),
    })
    .strict(),
]);

/**
 * Where a variable's data comes from. A query is stored as the checked
 * tree, naming collections and fields by ID, which the server checks again
 * with the queries package whenever it changes.
 */
export const variableSource = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('query'),
      query: z.json(),
      /** Values for the query's parameters, by name. */
      inputs: z.record(parameterName, variableInput),
    })
    .strict(),
  z.object({ type: z.literal('value'), value: fixedValue }).strict(),
  z
    .object({
      type: z.literal('parameter'),
      from: z.enum(['path', 'search']),
      name: parameterName,
      sample: z.string().max(1000),
    })
    .strict(),
]);

/**
 * How a published site loads a variable: rendered at publish, on each
 * request, or chosen from its inputs, which is the default.
 */
export const variableLoading = z.enum(['automatic', 'publish', 'request']);

export const variable = z
  .object({
    id: variableId,
    name: variableName,
    source: variableSource,
    scope: variableScope,
    loading: variableLoading,
    required: z.enum(['automatic', 'required', 'optional']).optional(),
  })
  .strict();

export const variablesDocument = z
  .object({
    version: z.literal(variablesDocumentVersion),
    variables: z.array(variable).max(maximumVariables),
  })
  .strict()
  .superRefine((document, context) => {
    const ids = new Set<string>();
    const names = new Set<string>();

    for (const item of document.variables) {
      const name = variableKey(item.name);

      if (ids.has(item.id)) {
        context.addIssue({
          code: 'custom',
          message: 'Give each variable its own ID.',
        });
      }

      if (names.has(name)) {
        context.addIssue({
          code: 'custom',
          message: `Two variables are called ${item.name}. Rename one.`,
        });
      }

      ids.add(item.id);
      names.add(name);
    }

    if (
      new TextEncoder().encode(JSON.stringify(document)).byteLength > 524288
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Keep the project’s variables under 512 KiB.',
      });
    }
  });

export type Variable = z.infer<typeof variable>;
export type VariableScope = z.infer<typeof variableScope>;
export type VariableSource = z.infer<typeof variableSource>;
export type VariableInput = z.infer<typeof variableInput>;
export type VariableLoading = z.infer<typeof variableLoading>;
export type VariablesDocument = z.infer<typeof variablesDocument>;

/** A page, as a scope reaches it: through itself or its app. */
export type ScopedPage = { id: string; partId: string };

/** A project without variables yet. */
export function createVariablesDocument(): VariablesDocument {
  return { version: variablesDocumentVersion, variables: [] };
}

/** A new variable ID. */
export function newVariableId() {
  return crypto.randomUUID();
}

/** Whether a variable is offered on a page. */
export function variableReaches(item: Variable, page: ScopedPage) {
  return (
    item.scope.project ||
    item.scope.apps.includes(page.partId) ||
    item.scope.pages.includes(page.id)
  );
}

/**
 * The variables a page can use, its own first: those scoped to the page
 * itself, then to its app, then to the whole project, each by name.
 */
export function pageVariables(document: VariablesDocument, page: ScopedPage) {
  function rank(item: Variable) {
    if (item.scope.pages.includes(page.id)) {
      return 0;
    }

    return item.scope.apps.includes(page.partId) ? 1 : 2;
  }

  return document.variables
    .filter((item) => variableReaches(item, page))
    .toSorted(
      (first, second) =>
        rank(first) - rank(second) || first.name.localeCompare(second.name),
    );
}

/** A name like `name` that no variable of the document has yet. */
export function freeVariableName(
  document: { variables: readonly Pick<Variable, 'name'>[] },
  name: string,
) {
  const taken = new Set(
    document.variables.map((item) => variableKey(item.name)),
  );
  const base = name.trim().slice(0, 36).trim();

  if (!taken.has(variableKey(base))) {
    return base;
  }

  for (let number = 2; ; number += 1) {
    const candidate = `${base} ${number}`;

    if (!taken.has(variableKey(candidate))) {
      return candidate;
    }
  }
}

/**
 * A new variable, scoped to the page it was made on, under a name no other
 * variable has.
 */
export function createVariable(
  document: VariablesDocument,
  name: string,
  source: VariableSource,
  pageId: string,
): Variable {
  return {
    id: newVariableId(),
    name: freeVariableName(document, name),
    source,
    scope: { project: false, apps: [], pages: [pageId] },
    loading: 'automatic',
  };
}

/** The document with a variable's scope reaching one more page. */
export function addPageToScope(
  document: VariablesDocument,
  id: string,
  pageId: string,
): VariablesDocument {
  return {
    ...document,
    variables: document.variables.map((item) =>
      item.id === id && !item.scope.pages.includes(pageId)
        ? {
            ...item,
            scope: { ...item.scope, pages: [...item.scope.pages, pageId] },
          }
        : item,
    ),
  };
}

/**
 * The document with an independent copy of a variable, scoped to one page
 * only, under a name of its own. Returns the copy's ID too.
 */
export function duplicateForPage(
  document: VariablesDocument,
  id: string,
  pageId: string,
) {
  const original = document.variables.find((item) => item.id === id);

  if (!original) {
    return { document, id: null };
  }

  const copy: Variable = {
    ...original,
    id: newVariableId(),
    name: freeVariableName(document, original.name),
    scope: { project: false, apps: [], pages: [pageId] },
  };

  return {
    document: { ...document, variables: [...document.variables, copy] },
    id: copy.id,
  };
}

/**
 * The document without the pages and apps a project no longer has in any
 * variable's scope, so deleted pages leave no trace in it.
 */
export function keepScopesWithin(
  document: VariablesDocument,
  apps: ReadonlySet<string>,
  pages: ReadonlySet<string>,
): VariablesDocument {
  return {
    ...document,
    variables: document.variables.map((item) => ({
      ...item,
      scope: {
        project: item.scope.project,
        apps: item.scope.apps.filter((app) => apps.has(app)),
        pages: item.scope.pages.filter((page) => pages.has(page)),
      },
    })),
  };
}
