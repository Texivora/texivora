import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { hidePage, listHiddenPages } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { useProjectPermission } from './project-access';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

type HiddenPage = Awaited<ReturnType<typeof listHiddenPages>>[number];

const none: HiddenPage[] = [];

function hiddenPagesQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['hidden-pages', projectId],
    queryFn: () => listHiddenPages({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/** The roles that can't see a page, for who can choose them. */
export function useHiddenFrom(pageId: string) {
  const { projectId } = projectRoute.useParams();
  const canChoose = useProjectPermission('project.share');
  const { data = none, isSuccess } = useQuery({
    ...hiddenPagesQueryOptions(projectId),
    enabled: canChoose,
  });

  return {
    canChoose,
    isLoaded: isSuccess,
    roles: data
      .filter((hidden) => hidden.pageId === pageId)
      .map(({ role }) => role),
  };
}

/** Hides a page from these roles, and shows it to all others. */
export function useHidePage(pageId: string) {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const { queryKey } = hiddenPagesQueryOptions(projectId);

  return useMutation({
    mutationFn: (roles: string[]) =>
      hidePage({ data: { projectId, pageId, roles } }),
    // One at a time, so that the last choice is the one that stays.
    scope: { id: `hidden-pages/${pageId}` },
    onMutate: async (roles) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (pages = none) => [
        ...pages.filter((hidden) => hidden.pageId !== pageId),
        ...roles.map((role) => ({ pageId, role })),
      ]);
    },
    onError: (cause) => notify.error('Page not hidden', cause.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}
