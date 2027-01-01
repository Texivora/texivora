import { useQueries } from '@tanstack/react-query';
import { getRouteApi, useParams, useSearch } from '@tanstack/react-router';
import {
  type ActiveState,
  conditionReferences,
  createPageDocument,
  givenText,
  isValueSource,
  linkedNode,
  linkedText,
  nodeSources,
  nodeVariables,
  type PageDocument,
  type PageNode,
  pageVariables,
  type ReadLink,
  type ResolvedStates,
  requiredVariable,
  resolvePageStates,
  resolveStateNode,
  type ScopedPage,
  type StateData,
  type StatePreview,
  shownRows,
  type ValueLink,
  type ValueSource,
} from '@texivora/kernel';
import { describeQuery, parseQuery } from '@texivora/queries';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';
import { useProjectSession } from '../../../../-utils/studio-session';
import { useBackendPart } from '../../../-hooks/backend-part';
import { useCollections } from '../../../-hooks/collections';
import { useGiven } from '../../../-hooks/value-sources';
import { useVariables } from '../../../-hooks/variables';
import {
  queryPreviewOptions,
  type ReadyPreview,
} from '../../../-utils/query-preview';
import {
  inputSample,
  plainVariableData,
  type VariableData,
  variableInputs,
  variableSql,
} from '../../../-utils/variables';
import { useComponentDesign } from '../components/design';
import { PreviewWindowContext } from './window';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The most rows of a list the canvas draws, and of one inside another. */
const rowLimits = [12, 6];
/** The same in Preview, enough to fill a tall frame and scroll it. */
const previewRowLimits = [100, 24];

type CanvasData = {
  /** The page the canvas draws. */
  document: PageDocument;
  /** What each variable the page links to holds, by ID, once it is there. */
  variables: ReadonlyMap<string, VariableData>;
  /** Whether each variable the page uses is loading, failed or ready. */
  states: ReadonlyMap<string, StateData>;
  /** The state the designer chose to look at, if any. */
  preview: StatePreview | undefined;
  /** Whether elements show their own values instead of data. */
  placeholders: boolean;
  /** Whether the canvas is edited, not previewed. */
  editing: boolean;
  collapsedLists?: readonly string[] | undefined;
};

/** The row each list an element is drawn in shows, by its variable's ID. */
type CanvasRows = Readonly<Record<string, number>>;

const noStates: ResolvedStates = { active: new Map(), fallback: null };
const CanvasDataContext = createContext<CanvasData>({
  document: createPageDocument(),
  variables: new Map(),
  states: new Map(),
  preview: undefined,
  placeholders: false,
  editing: false,
});
const CanvasRowsContext = createContext<CanvasRows>({});
/** How many lists an element is drawn in, counting one inside itself. */
const CanvasDepthContext = createContext(0);
/** The state each element is in, for the rows it is drawn in. */
const CanvasStatesContext = createContext<ResolvedStates>(noStates);
/** Whether an element is drawn inside one still loading without a design. */
const CanvasLoadingContext = createContext(false);

/** The variables an element's data and its states' conditions name. */
function canvasVariables(node: PageNode) {
  const conditions = (node.states ?? []).flatMap((state) =>
    state.kind === 'custom'
      ? conditionReferences(state.condition).map(
          (reference) => reference.variable,
        )
      : [],
  );

  return [...nodeVariables(node), ...conditions];
}

/** The state the URL asks the canvas to show, if any. */
function statePreview(search: { state?: unknown; stateOwner?: unknown }) {
  if (
    typeof search.state !== 'string' ||
    typeof search.stateOwner !== 'string'
  ) {
    return undefined;
  }

  return { owner: search.stateOwner, state: search.state };
}

/**
 * The development data of the variables a page links to, for the elements
 * on its canvas. A query shows the SQL its draft applied, so the canvas
 * follows edits made beside it before they are saved.
 */
export function CanvasDataProvider({
  document,
  children,
  page,
  editing,
}: {
  document: PageDocument;
  children: ReactNode;
  page?: ScopedPage | undefined;
  editing: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const search = useSearch({ strict: false });
  const saved = useVariables();
  const params = useParams({ strict: false });
  const scoped = pageVariables(
    saved.document,
    page ?? { id: params.pageId ?? '', partId: params.partId ?? '' },
  );
  const variables = {
    ...saved,
    document: { ...saved.document, variables: scoped },
  };
  const backend = useBackendPart();
  const collections = useCollections();
  const drafts = useProjectSession(projectId, 'variables');
  const example = useComponentDesign()?.example?.fill?.variable;
  const linked = useMemo(
    () => [
      ...new Set([
        ...document.nodes.flatMap(canvasVariables),
        ...(example ? [example] : []),
      ]),
    ],
    [document, example],
  );
  const requests = useMemo(
    () =>
      linked.flatMap((id) => {
        const variable = variables.document.variables.find(
          (item) => item.id === id,
        );

        if (variable?.source.type !== 'query') {
          return [];
        }

        const draft = drafts?.[id];
        const sql = draft?.applied ?? variableSql(variable, collections);
        const parsed = parseQuery(sql, collections);
        const description = parsed.query
          ? describeQuery(parsed.query, collections)
          : null;
        const names = (description?.parameters ?? []).map(
          (parameter) => parameter.name,
        );
        const inputs = variableInputs(variable, draft, names);

        return [
          {
            id,
            sql,
            shape: description?.shape ?? 'list',
            parameters: Object.fromEntries(
              names.map((name) => [name, inputSample(inputs[name])]),
            ),
          },
        ];
      }),
    [linked, variables.document, drafts, collections],
  );
  const results = useQueries({
    queries: requests.map((request) => ({
      ...queryPreviewOptions(projectId, backend?.id ?? '', {
        query: request.sql,
        parameters: request.parameters,
        steps: [],
      }),
      enabled: backend !== undefined && request.sql.trim() !== '',
    })),
  });
  const identity = JSON.stringify([
    projectId,
    backend?.id,
    page ?? { id: params.pageId, partId: params.partId },
    scoped.map((variable) => [variable.id, variable.scope]),
  ]);
  const [retained, setRetained] = useState<{
    identity: string;
    previews: Map<
      string,
      { preview: ReadyPreview; shape: VariableData['shape'] }
    >;
  }>({ identity, previews: new Map() });
  const previews = new Map<
    string,
    { preview: ReadyPreview; shape: VariableData['shape'] }
  >();
  const failed = new Set<string>();

  requests.forEach((request, index) => {
    const result = results[index];
    const previous =
      retained.identity === identity
        ? retained.previews.get(request.id)
        : undefined;

    if (result?.data?.status === 'ready' && !result.isPlaceholderData) {
      previews.set(request.id, { preview: result.data, shape: request.shape });
    } else if (previous) {
      // A draft being typed keeps the last rows it showed.
      previews.set(request.id, previous);
    } else if (
      result?.isError ||
      (result?.data && result.data.status !== 'ready')
    ) {
      failed.add(request.id);
    }
  });

  if (
    retained.identity !== identity ||
    previews.size !== retained.previews.size ||
    [...previews].some(
      ([id, value]) =>
        value.preview !== retained.previews.get(id)?.preview ||
        value.shape !== retained.previews.get(id)?.shape,
    )
  ) {
    setRetained({ identity, previews });
  }

  const data = useMemo(() => {
    const loaded = new Map<string, VariableData>();

    for (const variable of variables.document.variables) {
      const plain = linked.includes(variable.id)
        ? plainVariableData(variable)
        : null;

      if (plain) {
        loaded.set(variable.id, plain);
      }
    }

    previews.forEach(({ preview, shape }, id) => {
      loaded.set(id, {
        columns: preview.columns,
        rows: preview.rows,
        shape,
      });
    });

    return loaded;
  }, [variables.document, linked, previews]);
  // Failures are compared by their IDs, as the queries' results change each render.
  const failedKey = [...failed].join();
  const states = useMemo(() => {
    const found = new Map<string, StateData>();

    for (const id of linked) {
      const variable = variables.document.variables.find(
        (item) => item.id === id,
      );
      const loaded = data.get(id);

      if (!variable) {
        continue;
      }

      const shape = loaded?.shape ?? 'list';
      const required = requiredVariable(variable, shape);

      if (loaded) {
        found.set(id, { status: 'ready', required, ...loaded });
      } else if (failedKey.split(',').includes(id)) {
        found.set(id, { status: 'error', shape, columns: [], rows: [] });
      } else if (
        variable.source.type === 'query' &&
        requests.some((request) => request.id === id && request.sql.trim())
      ) {
        found.set(id, { status: 'loading', shape, columns: [], rows: [] });
      }
    }

    return found;
  }, [linked, variables.document, data, failedKey, requests]);
  const preview = useMemo(
    () => statePreview({ state: search.state, stateOwner: search.stateOwner }),
    [search.state, search.stateOwner],
  );
  const value = useMemo(
    () => ({
      document,
      variables: data,
      states,
      preview,
      placeholders: search.placeholders === true,
      editing,
      collapsedLists: editing ? search.collapsedLists : undefined,
    }),
    [
      document,
      data,
      states,
      preview,
      search.placeholders,
      search.collapsedLists,
      editing,
    ],
  );
  const resolved = useMemo(() => pageStates(value, {}), [value]);

  return (
    <CanvasDataContext value={value}>
      <CanvasStatesContext value={resolved}>{children}</CanvasStatesContext>
    </CanvasDataContext>
  );
}

/**
 * The state each element is in at these list rows: only the chosen one in
 * the Placeholders view, otherwise what the data says, with the chosen state
 * in place of its owner's.
 */
function pageStates(data: CanvasData, rows: CanvasRows) {
  if (data.placeholders) {
    return resolvePageStates(data.document, new Map(), rows, data.preview);
  }

  return resolvePageStates(data.document, data.states, rows, data.preview);
}

/** Draws its elements as one row of a list. */
export function CanvasRow({
  variable,
  index,
  children,
}: {
  variable: string;
  index: number;
  children: ReactNode;
}) {
  const data = use(CanvasDataContext);
  const rows = use(CanvasRowsContext);
  const depth = use(CanvasDepthContext);
  const value = useMemo(
    () => ({ ...rows, [variable]: index }),
    [rows, variable, index],
  );
  const states = useMemo(() => pageStates(data, value), [data, value]);

  return (
    <CanvasDepthContext value={depth + 1}>
      <CanvasRowsContext value={value}>
        <CanvasStatesContext value={states}>{children}</CanvasStatesContext>
      </CanvasRowsContext>
    </CanvasDepthContext>
  );
}

/**
 * The state an element is in and the element as that state draws it: its
 * own state's and its parents' overrides applied, and hidden where its Show
 * in leaves it out.
 */
export function useElementState(node: PageNode): {
  node: PageNode;
  state: ActiveState | undefined;
} {
  const data = use(CanvasDataContext);
  const states = use(CanvasStatesContext);

  return useMemo(
    () => ({
      node: resolveStateNode(data.document, node, states),
      state: states.active.get(node.id),
    }),
    [data.document, node, states],
  );
}

/** Whether an element sits inside one loading without a design. */
export function useInLoading() {
  return use(CanvasLoadingContext);
}

/** Draws its elements as the skeleton of one still loading. */
export function CanvasLoading({
  loading,
  children,
}: {
  loading: boolean;
  children: ReactNode;
}) {
  const inherited = use(CanvasLoadingContext);

  return (
    <CanvasLoadingContext value={inherited || loading}>
      {children}
    </CanvasLoadingContext>
  );
}

/** Reads linked values from the rows an element is drawn in. */
function readRows(data: CanvasData, rows: CanvasRows): ReadLink {
  return (link) => {
    const variable = data.variables.get(link.variable);
    const index =
      variable?.columns.findIndex((column) => column.key === link.column) ?? -1;
    const column = variable?.columns[index];
    const row = variable?.rows[rows[link.variable] ?? 0];

    return column && row
      ? { value: row[index] ?? null, type: column.type }
      : undefined;
  };
}

/**
 * An element as the canvas shows it: its linked values from data where they
 * can be shown, otherwise, and in the Placeholders view, its own.
 */
export function useShownNode(node: PageNode): PageNode {
  const data = use(CanvasDataContext);
  const rows = use(CanvasRowsContext);

  return useGiven((give) =>
    data.placeholders ? node : linkedNode(node, readRows(data, rows), give),
  );
}

/**
 * How many rows of a list the canvas draws: up to 12, or 100 in Preview,
 * fewer in a list inside another, and one deeper than that, so lists of lists
 * stay quick to draw. At least one, which shows the design itself.
 */
export function useListRows(variable: string | undefined, node: PageNode) {
  const data = use(CanvasDataContext);
  const depth = use(CanvasDepthContext);
  const limits = use(PreviewWindowContext) ? previewRowLimits : rowLimits;

  if (
    !variable ||
    data.placeholders ||
    data.collapsedLists?.includes(node.id)
  ) {
    return 1;
  }

  const rows = shownRows(node, data.variables.get(variable)?.rows.length ?? 1);

  return Math.max(1, Math.min(rows, limits[depth] ?? 1));
}

/**
 * One linked value as the canvas shows it: its words, when they can be
 * shown, and the column it reads, when the variable still returns it.
 */
export function useLinkedValue(link: ValueLink | undefined) {
  const data = use(CanvasDataContext);
  const rows = use(CanvasRowsContext);

  if (!link) {
    return { column: undefined, text: undefined };
  }

  const column = data.variables
    .get(link.variable)
    ?.columns.find((item) => item.key === link.column);

  return {
    column,
    text: linkedText(link, readRows(data, rows)),
  };
}

/**
 * What a plugin gives a text, as the canvas shows it, or undefined when the
 * plugin has no answer.
 */
export function useGivenText(source: ValueSource) {
  const data = use(CanvasDataContext);
  const rows = use(CanvasRowsContext);

  return useGiven((give) => givenText(source, readRows(data, rows), give));
}

/** Whether the current element is already inside a repeated design. */
export function useInsideList() {
  return use(CanvasDepthContext) > 0;
}

/** Whether the canvas is edited, inside copies and repeated rows too. */
export function useCanvasEditing() {
  return use(CanvasDataContext).editing;
}

/** The page the canvas draws, for links to its sections. */
export function useCanvasPage() {
  return use(CanvasDataContext).document;
}

/** Whether the canvas shows elements' own content instead of their data. */
export function usePlaceholders() {
  return use(CanvasDataContext).placeholders;
}

/**
 * Reads linked values as the canvas shows them now, so unlinking keeps
 * what the builder sees. Nothing is read in the Placeholders view.
 */
export function useValueWords(node: PageNode) {
  const data = use(CanvasDataContext);
  const rows = use(CanvasRowsContext);
  const read = readRows(data, rows);
  const sources = useGiven(
    (give) =>
      new Map(
        data.placeholders
          ? []
          : nodeSources(node)
              .filter(isValueSource)
              .map(
                (source) => [source, givenText(source, read, give)] as const,
              ),
      ),
  );

  return (link: ValueLink | ValueSource) => {
    if (data.placeholders) {
      return undefined;
    }

    return isValueSource(link) ? sources.get(link) : linkedText(link, read);
  };
}
