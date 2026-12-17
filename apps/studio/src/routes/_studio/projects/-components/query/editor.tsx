import { useDebouncedValue } from '@tanstack/react-pacer';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  checkFlow,
  describeQuery,
  type Flow,
  type FlowProblem,
  type FlowStep,
  flowOf,
  flowSql,
  flowStepId,
  flowSteps,
  type ParsedQuery,
  parseQuery,
  type QueryParameter,
  stepSql,
} from '@texivora/queries';
import {
  createContext,
  type ReactNode,
  use,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useBackendPart } from '../../-hooks/backend-part';
import { useCollections } from '../../-hooks/collections';
import { useEditedQuery } from '../../-hooks/edited-query';
import { useItemEnvironment } from '../../-hooks/item-environment';
import { useQueryView } from '../../-hooks/query-view';
import {
  countedSteps,
  type QueryPreview,
  queryPreviewOptions,
  type ReadyPreview,
} from '../../-utils/query-preview';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** A query as it was applied: its SQL and, when it is one, its flow. */
type Applied = { sql: string; flow: Flow | null };

type QueryEditor = {
  /** The query as written now. */
  sql: string;
  parsed: ParsedQuery;
  /** The flow being built, or the one the SQL draws; `null` in code. */
  flow: Flow | null;
  /**
   * The step whose rows are shown, selected on the Visual tab; `null` for
   * the whole query, which the SQL tab always shows.
   */
  shown: FlowStep | null;
  /** Steps of the flow that no longer fit. */
  problems: FlowProblem[];
  parameters: QueryParameter[];
  values: Record<string, string>;
  /** Whether results follow edits after a pause, or wait for Apply. */
  live: boolean;
  /** Whether there are edits Apply would show. */
  unapplied: boolean;
  /** The result shown: the latest that ran, kept through errors. */
  result: ReadyPreview | null;
  /** What went wrong with the query applied last, if anything. */
  failure: string | null;
  loading: boolean;
  /** Development rows that reach each step, by its ID. */
  counts: Map<string, number | null>;
  editSql: (sql: string) => void;
  editFlow: (flow: Flow) => void;
  setValue: (name: string, value: string) => void;
  apply: () => void;
};

const QueryEditorContext = createContext<QueryEditor | null>(null);

export function useQueryEditor() {
  const editor = use(QueryEditorContext);

  if (!editor) {
    throw new Error('useQueryEditor must be used inside QueryEditorProvider.');
  }

  return editor;
}

function failureOf(preview: QueryPreview | undefined, parsed: ParsedQuery) {
  if (parsed.problem) {
    return parsed.problem.message;
  }

  if (preview?.status === 'invalid') {
    return preview.problem.message;
  }

  if (preview?.status === 'failed') {
    return preview.message;
  }

  return null;
}

/**
 * The query being tried, how it is applied and what it returns on
 * development data, for the editor's tabs, chart and results.
 */
export function QueryEditorProvider({ children }: { children: ReactNode }) {
  const { projectId } = projectRoute.useParams();
  const { step, tab, apply: applyMode } = useQueryView();
  const selected = tab === 'sql' ? undefined : step;
  const backend = useBackendPart();
  const environment = useItemEnvironment();
  const resultKey = JSON.stringify([projectId, backend?.id, environment]);
  const collections = useCollections();
  const { sql, setSql, loaded, values, setValue, publish } = useEditedQuery();
  // A flow edited on the chart, ahead of the SQL it writes, keeps the
  // steps that are not filled in yet.
  const [edited, setEdited] = useState<Flow | null>(null);
  const [manual, setManual] = useState<Applied | null>(null);
  const [lastGood, setLastGood] = useState<{
    key: string;
    result: ReadyPreview;
  } | null>(null);
  const live = applyMode !== 'manual';

  const parsed = useMemo(
    () => parseQuery(sql, collections),
    [sql, collections],
  );
  const flow = useMemo(() => {
    if (edited) {
      return edited;
    }

    return parsed.query ? flowOf(parsed.query, collections) : null;
  }, [edited, parsed, collections]);
  const current = useMemo(() => ({ sql, flow }), [sql, flow]);
  const [debounced] = useDebouncedValue(current, { wait: 500 });

  // Off, the query applied stays until Apply, starting from the draft.
  if (!live && manual === null && loaded) {
    setManual(current);
  }

  if (live && manual !== null) {
    setManual(null);
  }

  const applied = live ? debounced : (manual ?? debounced);

  // Canvases beside a variable's query follow what is applied.
  useEffect(() => {
    if (loaded) {
      publish(applied.sql);
    }
  }, [loaded, applied.sql, publish]);
  const appliedParsed = useMemo(
    () => parseQuery(applied.sql, collections),
    [applied.sql, collections],
  );
  const request = useMemo(() => {
    const steps = applied.flow ? flowSteps(applied.flow) : [];
    const queries = applied.flow ? stepSql(applied.flow, collections) : [];
    const shownIndex = steps.findIndex(
      (candidate) => flowStepId(candidate) === selected,
    );
    const names = appliedParsed.query
      ? describeQuery(appliedParsed.query, collections).parameters.map(
          (parameter) => parameter.name,
        )
      : [];

    return {
      query: queries[shownIndex] ?? applied.sql,
      parameters: Object.fromEntries(
        names.map((name) => [name, values[name] ?? '']),
      ),
      steps: queries.slice(0, countedSteps),
      ids: steps.slice(0, countedSteps).map(flowStepId),
    };
  }, [applied, appliedParsed, collections, selected, values]);
  const preview = useQuery({
    ...queryPreviewOptions(projectId, backend?.id ?? '', {
      environment,
      query: request.query,
      parameters: request.parameters,
      steps: request.steps,
    }),
    enabled:
      backend !== undefined &&
      appliedParsed.query !== null &&
      applied.sql.trim() !== '',
  });

  if (
    preview.data?.status === 'ready' &&
    !preview.isPlaceholderData &&
    (preview.data !== lastGood?.result || lastGood.key !== resultKey)
  ) {
    setLastGood({ key: resultKey, result: preview.data });
  }

  const editor = useMemo((): QueryEditor => {
    const ready = preview.data?.status === 'ready' ? preview.data : null;
    const kept = lastGood?.key === resultKey ? lastGood.result : null;

    return {
      sql,
      parsed,
      flow,
      shown:
        (flow &&
          flowSteps(flow).find(
            (candidate) => flowStepId(candidate) === selected,
          )) ??
        null,
      problems: flow ? checkFlow(flow, collections) : [],
      parameters: parsed.query
        ? describeQuery(parsed.query, collections).parameters
        : [],
      values,
      live,
      unapplied: applied.sql !== sql || applied.flow !== flow,
      // An empty query, such as one just cleared, has no rows to show.
      result: applied.sql.trim() === '' ? null : (ready ?? kept),
      failure:
        applied.sql.trim() === ''
          ? null
          : (preview.error?.message ?? failureOf(preview.data, appliedParsed)),
      loading: preview.isFetching,
      counts: new Map(
        request.ids.map((id, index) => [id, ready?.counts[index] ?? null]),
      ),
      editSql: (next) => {
        setEdited(null);
        setSql(next);
      },
      editFlow: (next) => {
        setEdited(next);
        setSql(flowSql(next, collections));
      },
      setValue,
      apply: () => setManual(current),
    };
  }, [
    sql,
    parsed,
    flow,
    selected,
    collections,
    values,
    live,
    applied,
    preview.data,
    preview.isFetching,
    lastGood,
    resultKey,
    preview.error,
    appliedParsed,
    request.ids,
    current,
    setSql,
    setValue,
  ]);

  return <QueryEditorContext value={editor}>{children}</QueryEditorContext>;
}
