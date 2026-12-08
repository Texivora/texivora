import { useLocation, useRouter } from '@tanstack/react-router';
import type { PageDocument } from '@texivora/kernel';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { tabHref, tabIdentity } from './location';

type Values = { name: string; document: PageDocument };
export type PageDraft = {
  values: Values;
  baseline: Values;
  revision: number;
  selection?: string[];
};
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
} | null>(null);

export function StudioTabsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const location = useLocation();
  const [tabs, setTabs] = useState<StudioTab[]>(() => [
    { ...tabIdentity(location.pathname), href: tabHref(location.href) },
  ]);
  const [dirtyKeys, setDirtyKeys] = useState(new Set<string>());
  const drafts = useRef(new Map<string, PageDraft>());
  const selections = useRef(new Map<string, string[]>());
  const switching = useRef(false);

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
        const tab = {
          ...tabIdentity(current.pathname),
          href: tabHref(current.href),
        };
        setTabs((previous) =>
          previous.some((item) => item.key === tab.key)
            ? previous.map((item) => (item.key === tab.key ? tab : item))
            : [...previous, tab],
        );
        switching.current = false;
      }),
    [router],
  );

  function setDraft(key: string, draft: PageDraft | undefined) {
    const dirty =
      draft && JSON.stringify(draft.values) !== JSON.stringify(draft.baseline);

    if (dirty) {
      drafts.current.set(key, draft);
    } else {
      drafts.current.delete(key);
    }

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
    for (const key of selections.current.keys()) {
      if (key.startsWith(`${projectId}/`)) {
        selections.current.delete(key);
      }
    }

    for (const key of drafts.current.keys()) {
      if (key.startsWith(`${projectId}/`)) {
        setDraft(key, undefined);
      }
    }
  }

  async function close(key: string) {
    const next = tabs.filter((tab) => tab.key !== key);

    if (!next.length) {
      await navigate('/projects');
      setTabs([{ key: '/projects', href: '/projects' }]);

      return;
    }

    if (tabIdentity(location.pathname).key === key) {
      const index = tabs.findIndex((tab) => tab.key === key);
      await navigate(next[Math.max(0, index - 1)]?.href ?? '/projects');
    }

    setTabs((previous) => previous.filter((tab) => tab.key !== key));
  }

  return (
    <TabsContext
      value={{
        tabs,
        dirtyKeys,
        getDraft: (key) => drafts.current.get(key),
        setDraft,
        getSelection: (key) => selections.current.get(key),
        setSelection: (key, selection) =>
          selections.current.set(key, selection),
        navigate,
        isSwitching: () => switching.current,
        discardProject,
        close,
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
