import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { inputSample } from '../-utils/variables';
import { useDockedVariable } from './query-dock';
import { useQueryDraft } from './query-draft';
import { useVariableDraft } from './variable-draft';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * The query the open editor changes: the docked variable's, or the Data screen's own, kept in this
 * browser. Values to try its parameters with come along: a variable keeps
 * them as its inputs' samples.
 */
export function useEditedQuery() {
  const { projectId } = projectRoute.useParams();
  const { variableId } = useDockedVariable();
  const [sql, setSql, loaded] = useQueryDraft(projectId);
  const [values, setValues] = useState<Record<string, string>>({});
  const variable = useVariableDraft(variableId);

  if (variableId) {
    return {
      sql: variable.sql,
      setSql: variable.setSql,
      loaded: variable.loaded,
      values: Object.fromEntries(
        Object.entries(variable.inputs).map(([name, input]) => [
          name,
          inputSample(input),
        ]),
      ),
      setValue: (name: string, value: string) => {
        const input = variable.inputs[name] ?? {
          type: 'search',
          name,
          sample: '',
        };

        variable.setInput(
          name,
          input.type === 'value'
            ? { type: 'value', value }
            : { ...input, sample: value },
        );
      },
      /** Shows the SQL applied on canvases, which follow the variable. */
      publish: variable.setApplied,
    };
  }

  return {
    sql,
    setSql,
    loaded,
    values,
    setValue: (name: string, value: string) =>
      setValues((previous) => ({ ...previous, [name]: value })),
    publish: (_applied: string) => undefined,
  };
}
