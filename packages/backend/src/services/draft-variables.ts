import {
  expandCopies,
  freeVariableName,
  type PageDocument,
  pageDataColumns,
  pageDataVariables,
  type Variable,
  variableKey,
} from '@texivora/kernel';
import {
  describeQuery,
  type QueryCollection,
  readStoredQuery,
} from '@texivora/queries';
import { variableSource } from '../agents/outline';
import { contentVersion, withDrafted } from './draft-overlay';
import type { DraftedVariable } from './draft-records';

/** The project's variables as a draft adds, changes and deletes them. */
export function joinedVariables(
  saved: readonly Variable[],
  drafted: readonly DraftedVariable[] = [],
  removed: readonly { id: string }[] = [],
): Variable[] {
  return withDrafted(
    saved,
    drafted,
    {
      keyOf: variableKey,
      free: (taken, name) =>
        freeVariableName(
          { variables: taken.map((item) => ({ name: item })) },
          name,
        ),
    },
    ({ id, name, source, scope, loading, required }) => ({
      id,
      name,
      source,
      scope,
      loading,
      ...(required && { required }),
    }),
    removed,
  );
}

/** What an agent can change of a variable, in short. */
export function variableVersion({ name, source, loading, required }: Variable) {
  return contentVersion(name, source, loading, required);
}

/** The columns pages can show of a variable, by the key links name them by. */
export function variableColumns(
  { source }: Pick<Variable, 'source'>,
  collections: readonly QueryCollection[],
) {
  if (source.type !== 'query') {
    return [{ key: 'value', name: 'value', type: 'text' as const }];
  }

  const { query } = readStoredQuery(source.query, collections);

  return query
    ? describeQuery(query, collections).columns.map(({ key, name, type }) => ({
        key,
        name,
        type,
      }))
    : [];
}

type Shown = { name: string; document: PageDocument };

/** The pages that show a variable, also in copies of components. */
export function pagesOfVariable<Page extends Shown>(
  variableId: string,
  pages: readonly Page[],
  components: Parameters<typeof expandCopies>[1],
) {
  return pages.filter(({ document }) =>
    pageDataVariables(expandCopies(document, components)).includes(variableId),
  );
}

/** The variables whose query these collections do not have everything for. */
export function unreadableVariables<Item extends Pick<Variable, 'source'>>(
  variables: readonly Item[],
  collections: readonly QueryCollection[],
) {
  return variables.filter(
    ({ source }) =>
      source.type === 'query' &&
      !readStoredQuery(source.query, collections).query,
  );
}

/** A variable with the collections it reads, which a draft can change too. */
export type VariableVersion = {
  variable: Variable;
  collections: readonly QueryCollection[];
};

/** The columns that only the first of two versions of a variable has. */
export function ownColumns([having, lacking]: readonly [
  VariableVersion,
  VariableVersion,
]) {
  const others = variableColumns(lacking.variable, lacking.collections);

  return variableColumns(having.variable, having.collections).filter(
    ({ key }) => !others.some((column) => column.key === key),
  );
}

/** Where pages show some columns of a variable, also in copies. */
export function shownColumns(
  variableId: string,
  columns: ReturnType<typeof variableColumns>,
  pages: readonly Shown[],
  components: Parameters<typeof expandCopies>[1],
) {
  return pages.flatMap(({ name, document }) => {
    const shown = pageDataColumns(expandCopies(document, components)).get(
      variableId,
    );

    return columns
      .filter(({ key }) => shown?.has(key))
      .map((column) => ({ page: name, column: column.name }));
  });
}

/** A variable's data as someone would write it, with its query's inputs. */
export function sourceText(
  variable: Variable,
  collections: readonly QueryCollection[],
) {
  const { source } = variable;
  const inputs =
    source.type === 'query'
      ? Object.entries(source.inputs).map(([name, input]) =>
          input.type === 'value'
            ? `:${name} is ${JSON.stringify(input.value)}`
            : `:${name} is ${input.name} in the address`,
        )
      : [];

  return [variableSource(variable, collections), ...inputs].join('\n');
}
