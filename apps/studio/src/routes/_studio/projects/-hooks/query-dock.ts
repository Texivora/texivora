import {
  getRouteApi,
  useMatch,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import { createContext, useContext } from 'react';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** True where the query shares a tab with the inspector and cannot grow. */
export const QueryDockTabbedContext = createContext(false);

/** Whether the query is a tab beside the inspector instead of a dock. */
export function useQueryDockTabbed() {
  return useContext(QueryDockTabbedContext);
}

/**
 * The variable whose query the dock shows: named by the Data screen's
 * address, or by a page editor's `queryVariable`.
 */
export function useDockedVariable() {
  const { projectId } = projectRoute.useParams();
  const params = useParams({ strict: false });
  const search = useSearch({ strict: false });

  return { projectId, variableId: params.variableId ?? search.queryVariable };
}

/** One dock action contract for the sidebar, header and keyboard shortcut. */
export function useQueryDock() {
  const { projectId } = projectRoute.useParams();
  const { queryDock, queryVariable } = useSearch({ strict: false });
  const navigate = useNavigate();
  const scratch = useMatch({
    from: '/_studio/projects/$projectId/data/_first/query',
    shouldThrow: false,
  });
  const variable = useMatch({
    from: '/_studio/projects/$projectId/data/_first/variables/$variableId',
    shouldThrow: false,
  });
  const open = Boolean(queryDock || scratch || variable || queryVariable);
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
        search: (previous) => ({
          ...previous,
          queryDock: undefined,
          queryVariable: undefined,
        }),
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

  return {
    open,
    full,
    variable: Boolean(variable || queryVariable),
    close,
    toggle,
    maximize,
  };
}
