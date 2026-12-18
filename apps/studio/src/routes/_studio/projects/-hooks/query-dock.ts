import {
  getRouteApi,
  useMatch,
  useNavigate,
  useSearch,
} from '@tanstack/react-router';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** One dock action contract for the sidebar, header and keyboard shortcut. */
export function useQueryDock() {
  const { projectId } = projectRoute.useParams();
  const { queryDock } = useSearch({ strict: false });
  const navigate = useNavigate();
  const scratch = useMatch({
    from: '/_studio/projects/$projectId/data/query',
    shouldThrow: false,
  });
  const variable = useMatch({
    from: '/_studio/projects/$projectId/data/variables/$variableId',
    shouldThrow: false,
  });
  const open = Boolean(queryDock || scratch || variable);
  const full = queryDock === 'full';

  function close() {
    if (scratch || variable) {
      void navigate({
        from: '/projects/$projectId/data',
        to: '/projects/$projectId/data',
        params: { projectId },
        resetScroll: false,
        search: (previous) => ({
          ...previous,
          queryDock: undefined,
          step: undefined,
        }),
      });
    } else {
      void navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, queryDock: undefined }),
      });
    }
  }

  function toggle() {
    if (open) {
      close();
    } else {
      void navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, queryDock: 'open' }),
      });
    }
  }

  function maximize() {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        queryDock: full ? 'open' : 'full',
      }),
    });
  }

  return { open, full, variable: Boolean(variable), close, toggle, maximize };
}
