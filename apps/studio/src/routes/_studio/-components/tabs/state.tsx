import { useLocation, useRouter } from '@tanstack/react-router';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  draftKeys,
  forgetAllProjects,
  forgetProject,
  type PageDraft,
  readPageSession,
  updatePageSession,
} from '../../-utils/studio-session';
import { forgetPageHistories } from '../../projects/-utils/history';
import { tabHref, tabIdentity } from './location';

export type { PageDraft };
export type StudioTab = {
  key: string;
  href: string;
  projectId?: string;
  workspaceId?: string;
};

const TabsContext = createContext<{
  tabs: StudioTab[];
  dirtyKeys: Set<string>;
  getDraft: (key: string) => PageDraft | undefined;
  setDraft: (key: string, draft: PageDraft | undefined) => void;
  getSelection: (key: string) => string[] | undefined;
  setSelection: (key: string, selection: string[]) => void;
  navigate: (href: string) => Promise<void>;
  isSwitching: () => boolean;
  discardProject: (projectId: string) => void;
  close: (key: string) => Promise<void>;
  closeAll: () => Promise<void>;
  recent: StudioTab[];
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  getBoardPosition: (key: string) => { x: number; y: number } | undefined;
  setBoardPosition: (key: string, position: { x: number; y: number }) => void;
} | null>(null);

/** A page's session from its `project/page` key. */
function pageSessionOf(key: string) {
  const [projectId = '', pageId = ''] = key.split('/');

  return readPageSession(projectId, pageId);
}

export function StudioTabsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const location = useLocation();
  const [tabs, setTabs] = useState<StudioTab[]>(() =>
    location.pathname === '/'
      ? []
      : [{ ...tabIdentity(location.pathname), href: tabHref(location.href) }],
  );
  const [recent, setRecent] = useState<StudioTab[]>(() => {
    const identity = tabIdentity(location.pathname);

    return identity.projectId
      ? [{ ...identity, href: tabHref(location.href) }]
      : [];
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [dirtyKeys, setDirtyKeys] = useState(() => new Set<string>());
  const switching = useRef(false);

  // Drafts outlive reloads in session storage, so they start dirty. They are
  // read after hydration, because the server has no session storage.
  useEffect(() => {
    const keys = draftKeys();

    if (keys.length) {
      setDirtyKeys(new Set(keys));
    }
  }, []);

  useEffect(() => {
    if (dirtyKeys.size === 0) {
      return;
    }

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [dirtyKeys.size]);

  useEffect(
    () =>
      router.subscribe('onResolved', () => {
        const current = router.state.location;

        if (
          current.pathname === '/' ||
          current.pathname.startsWith('/settings')
        ) {
          switching.current = false;

          return;
        }

        const tab = {
          ...tabIdentity(current.pathname),
          href: tabHref(current.href),
        };
        setTabs((previous) =>
          previous.some((item) => item.key === tab.key)
            ? previous.map((item) => (item.key === tab.key ? tab : item))
            : [...previous, tab],
        );

        if (tab.projectId) {
          setRecent((previous) =>
            [tab, ...previous.filter((item) => item.key !== tab.key)].slice(
              0,
              8,
            ),
          );
        }

        switching.current = false;
      }),
    [router],
  );

  function setDraft(key: string, draft: PageDraft | undefined) {
    const dirty =
      draft && JSON.stringify(draft.values) !== JSON.stringify(draft.baseline);

    const [projectId = '', pageId = ''] = key.split('/');
    updatePageSession(projectId, pageId, { draft: dirty ? draft : undefined });

    setDirtyKeys((previous) => {
      if (previous.has(key) === !!dirty) {
        return previous;
      }

      const next = new Set(previous);

      if (dirty) {
        next.add(key);
      } else {
        next.delete(key);
      }

      return next;
    });
  }

  async function navigate(href: string) {
    switching.current = true;

    try {
      await router.navigate({ href });
    } finally {
      switching.current = false;
    }
  }

  function discardProject(projectId: string) {
    forgetProject(projectId);
    forgetPageHistories(projectId);
    setDirtyKeys((previous) => {
      const next = new Set(
        [...previous].filter((key) => !key.startsWith(`${projectId}/`)),
      );

      return next.size === previous.size ? previous : next;
    });
  }

  async function close(key: string) {
    const next = tabs.filter((tab) => tab.key !== key);
    const projectId = tabs.find((tab) => tab.key === key)?.projectId;

    // Closing a project's tab forgets its session, drafts or not.
    if (projectId) {
      discardProject(projectId);
    }

    if (!next.length) {
      await navigate('/');
      setTabs([]);

      return;
    }

    if (tabIdentity(location.pathname).key === key) {
      const index = tabs.findIndex((tab) => tab.key === key);
      await navigate(next[Math.max(0, index - 1)]?.href ?? '/projects');
    }

    setTabs((previous) => previous.filter((tab) => tab.key !== key));
  }

  async function closeAll() {
    await navigate('/');
    forgetAllProjects();
    forgetPageHistories();
    setDirtyKeys(new Set());
    setTabs([]);
  }

  return (
    <TabsContext
      value={{
        tabs,
        dirtyKeys,
        getDraft: (key) => pageSessionOf(key).draft,
        setDraft,
        getSelection: (key) => pageSessionOf(key).selection,
        setSelection: (key, selection) => {
          const [projectId = '', pageId = ''] = key.split('/');
          updatePageSession(projectId, pageId, { selection });
        },
        navigate,
        isSwitching: () => switching.current,
        discardProject,
        close,
        closeAll,
        recent,
        commandOpen,
        setCommandOpen,
        getBoardPosition: (key) => pageSessionOf(key).board,
        setBoardPosition: (key, board) => {
          const [projectId = '', pageId = ''] = key.split('/');
          updatePageSession(projectId, pageId, { board });
        },
      }}
    >
      {children}
    </TabsContext>
  );
}

export function useStudioTabs() {
  const context = useContext(TabsContext);

  if (!context) {
    throw new Error('Studio tabs require StudioTabsProvider.');
  }

  return context;
}
