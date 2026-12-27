import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  createVariablesDocument,
  type VariablesDocument,
} from '@texivora/kernel';
import { saveVariables } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { releasesKey } from '../-utils/releases';
import { variablesQueryOptions } from '../-utils/saved-variables';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const noVariables = createVariablesDocument();

/** The open project's saved variables; none until they load. */
export function useVariables() {
  const { projectId } = projectRoute.useParams();
  const query = useQuery(variablesQueryOptions(projectId));

  return {
    document: query.data?.variables ?? noVariables,
    revision: query.data?.revision ?? 0,
    loaded: query.isSuccess,
  };
}

/**
 * Saves a change to the open project's variables. The change is made to
 * the variables as last saved, and a save made elsewhere since is refused
 * and loaded again.
 */
export function useSaveVariables() {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const options = variablesQueryOptions(projectId);

  return useMutation({
    scope: { id: `project-variables:${projectId}` },
    mutationFn: async (
      change: (document: VariablesDocument) => VariablesDocument,
    ) => {
      const current = await queryClient.ensureQueryData(options);

      return saveVariables({
        data: {
          projectId,
          expectedRevision: current.revision,
          variables: change(current.variables),
        },
      });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(options.queryKey, saved);
      // They tell whether the live site shows the variables as they are now.
      void queryClient.invalidateQueries({ queryKey: releasesKey(projectId) });
    },
    onError: (cause) => {
      notify.error('Variables not saved', cause.message);
      void queryClient.invalidateQueries({ queryKey: options.queryKey });
    },
  });
}
