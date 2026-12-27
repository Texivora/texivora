import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { VariableInput } from '@texivora/kernel';
import { useMemo } from 'react';
import { useStudioTabs } from '../../-components/tabs/state';
import {
  readProjectSession,
  useProjectSession,
  type VariableDraft,
} from '../../-utils/studio-session';
import { collectionsQueryOptions } from '../-utils/collections';
import { variableSql } from '../-utils/variables';
import { useBackendPart } from './backend-part';
import { useVariables } from './variables';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const noInputs: Record<string, VariableInput> = {};

/**
 * A variable's query as it is being edited: its draft while there is one,
 * otherwise as saved. The draft lives in this browser tab until it is
 * saved or discarded, and canvases show the SQL it applied.
 */
export function useVariableDraft(variableId: string | undefined) {
  const { projectId } = projectRoute.useParams();
  const variables = useVariables();
  const backend = useBackendPart();
  const collections = useQuery({
    ...collectionsQueryOptions(projectId, backend?.id ?? ''),
    enabled: backend !== undefined,
  });
  const tabs = useStudioTabs();
  const draft = useProjectSession(projectId, 'variables')?.[variableId ?? ''];
  const variable = variables.document.variables.find(
    (item) => item.id === variableId,
  );
  const saved = useMemo(
    () => variableSql(variable, collections.data ?? []),
    [variable, collections.data],
  );
  const savedInputs =
    variable?.source.type === 'query' ? variable.source.inputs : noInputs;
  const current: VariableDraft = draft ?? { sql: saved, applied: saved };
  const inputs = current.inputs ?? savedInputs;

  /**
   * Changes the draft, or forgets it once it matches the saved query. It
   * changes the draft as it is now: an edit can land between a render and
   * the effects that follow it, which must not write back what it replaced.
   */
  function keep(change: Partial<VariableDraft>) {
    if (!variableId) {
      return;
    }

    const latest = readProjectSession(projectId).variables?.[variableId];
    const next: VariableDraft = {
      ...(latest ?? { sql: saved, applied: saved }),
      ...change,
    };

    const unchanged =
      next.sql === saved &&
      next.applied === saved &&
      JSON.stringify(next.inputs ?? savedInputs) ===
        JSON.stringify(savedInputs);

    tabs.setVariableDraft(
      projectId,
      variableId,
      unchanged
        ? undefined
        : {
            ...next,
            baseline: latest
              ? latest.baseline
              : JSON.stringify(variable?.source),
          },
    );
  }

  return {
    variable,
    /** Whether the variable and the collections it reads have loaded. */
    loaded:
      variables.loaded && (backend === undefined || collections.isSuccess),
    dirty: draft !== undefined,
    sql: current.sql,
    applied: current.applied,
    inputs,
    baseline: current.baseline,
    setSql: (sql: string) => keep({ sql }),
    setApplied: (applied: string) => {
      if (applied !== current.applied) {
        keep({ applied });
      }
    },
    setInput: (name: string, input: VariableInput) =>
      keep({
        inputs: {
          ...savedInputs,
          ...readProjectSession(projectId).variables?.[variableId ?? '']
            ?.inputs,
          [name]: input,
        },
      }),
    discard: () => {
      if (variableId) {
        tabs.setVariableDraft(projectId, variableId, undefined);
      }
    },
  };
}
