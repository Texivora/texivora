import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  type ComponentsDocument,
  createComponentsDocument,
} from '@texivora/kernel';
import { saveComponents } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { componentsQueryOptions } from '../-utils/components';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const noComponents = createComponentsDocument();

/** The open project's saved components; none until they load. */
export function useComponents() {
  const { projectId } = projectRoute.useParams();
  const query = useQuery(componentsQueryOptions(projectId));

  return {
    document: query.data?.components ?? noComponents,
    revision: query.data?.revision ?? 0,
    loaded: query.isSuccess,
  };
}

/**
 * Saves a change to the open project's components. The change is made to
 * the components as last saved, and a save made elsewhere since is refused
 * and loaded again.
 */
export function useSaveComponents() {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const options = componentsQueryOptions(projectId);

  return useMutation({
    mutationFn: async (
      change: (document: ComponentsDocument) => ComponentsDocument,
    ) => {
      const current = await queryClient.ensureQueryData(options);

      return saveComponents({
        data: {
          projectId,
          expectedRevision: current.revision,
          components: change(current.components),
        },
      });
    },
    onSuccess: (saved) => queryClient.setQueryData(options.queryKey, saved),
    onError: (cause) => {
      notify.error('Components not saved', cause.message);
      void queryClient.invalidateQueries({ queryKey: options.queryKey });
    },
  });
}
