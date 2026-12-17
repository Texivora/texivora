import { useQueries } from '@tanstack/react-query';
import { getRouteApi, useParams, useSearch } from '@tanstack/react-router';
import {
  formatValue,
  type ListLink,
  linkedVariables,
  type PageDocument,
  type PageNode,
  pageVariables,
  type ScopedPage,
  type TextTemplate,
  type ValueLink,
} from '@texivora/kernel';
import { describeQuery, parseQuery } from '@texivora/queries';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';
import { z } from 'zod';
import { useProjectSession } from '../../../../-utils/studio-session';
import { useBackendPart } from '../../../-hooks/backend-part';
import { useCollections } from '../../../-hooks/collections';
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

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The most rows of a list the canvas draws. */
export const canvasRows = 12;

type CanvasData = {
  /** What each variable the page links to holds, by ID, once it is there. */
  variables: ReadonlyMap<string, VariableData>;
  /** Whether elements show their own values instead of data. */
  placeholders: boolean;
};

/** The row each list an element is drawn in shows, by its variable's ID. */
type CanvasRows = Readonly<Record<string, number>>;

const CanvasDataContext = createContext<CanvasData>({
  variables: new Map(),
  placeholders: false,
});
const CanvasRowsContext = createContext<CanvasRows>({});
// An image field holds the ID of an image in the project's library.
const assetId = z.uuid();

/** The variables an element's links name. */
function nodeVariables(node: PageNode) {
  return node.type === 'circle' || !node.links
    ? []
    : linkedVariables(node.links);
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
}: {
  document: PageDocument;
  children: ReactNode;
  page?: ScopedPage | undefined;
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
  const drafts = useProjectSession(projectId).variables;
  const linked = useMemo(
    () => [...new Set(document.nodes.flatMap(nodeVariables))],
    [document],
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

  requests.forEach((request, index) => {
    const result = results[index];
    const previous =
      retained.identity === identity
        ? retained.previews.get(request.id)
        : undefined;

    if (result?.data?.status === 'ready' && !result.isPlaceholderData) {
      previews.set(request.id, { preview: result.data, shape: request.shape });
    } else if (previous) {
      previews.set(request.id, previous);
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
  const value = useMemo(
    () => ({ variables: data, placeholders: search.placeholders === true }),
    [data, search.placeholders],
  );

  return <CanvasDataContext value={value}>{children}</CanvasDataContext>;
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
  const rows = use(CanvasRowsContext);
  const value = useMemo(
    () => ({ ...rows, [variable]: index }),
    [rows, variable, index],
  );

  return <CanvasRowsContext value={value}>{children}</CanvasRowsContext>;
}

/**
 * A link's value as its display options show it, or undefined when it has
 * none to show: its variable or column is gone, its data has not loaded, or
 * its row is missing.
 */
function linkedValue(data: CanvasData, rows: CanvasRows, link: ValueLink) {
  const variable = data.variables.get(link.variable);
  const index =
    variable?.columns.findIndex((column) => column.key === link.column) ?? -1;
  const column = variable?.columns[index];
  const row = variable?.rows[rows[link.variable] ?? 0];

  if (!column || !row) {
    return undefined;
  }

  return { value: row[index] ?? null, type: column.type };
}

function linkedText(data: CanvasData, rows: CanvasRows, link: ValueLink) {
  const found = linkedValue(data, rows, link);

  return found && formatValue(found.value, found.type, link.display);
}

/** A template's words, when every value in it can be shown. */
function templateWords(
  data: CanvasData,
  rows: CanvasRows,
  template: TextTemplate,
) {
  const words: string[] = [];

  for (const part of template) {
    const text = typeof part === 'string' ? part : linkedText(data, rows, part);

    if (text === undefined) {
      return undefined;
    }

    words.push(text);
  }

  return words.join('');
}

/**
 * An element as the canvas shows it: its linked text, image and
 * description from data where they can be shown, otherwise, and in the
 * Placeholders view, its own values.
 */
export function useShownNode(node: PageNode): PageNode {
  const data = use(CanvasDataContext);
  const rows = use(CanvasRowsContext);

  if (data.placeholders || node.type === 'circle' || !node.links) {
    return node;
  }

  if (node.type === 'image') {
    const image = node.links.image && linkedValue(data, rows, node.links.image);
    const linkedImage = assetId.safeParse(image?.value);
    const alt = node.links.alt && linkedText(data, rows, node.links.alt);

    return {
      ...node,
      ...(linkedImage.success && { assetId: linkedImage.data }),
      ...(alt !== undefined && { alt }),
    };
  }

  const text = node.links.text && templateWords(data, rows, node.links.text);

  return text === undefined ? node : { ...node, text };
}

/**
 * How many rows a list draws: its data's rows, up to `canvasRows`, and at
 * least the one its contents are edited in.
 */
export function useListRows(list: ListLink | undefined) {
  const data = use(CanvasDataContext);

  if (!list || data.placeholders) {
    return 1;
  }

  const rows = data.variables.get(list.variable)?.rows.length ?? 1;

  return Math.max(1, Math.min(rows, canvasRows));
}
