import { useQuery } from '@tanstack/react-query';
import { useBlocker, useLocation, useRouter } from '@tanstack/react-router';
import { defaultAppearance, defaultLinkTarget } from '@texivora/kernel';
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { appearanceQueryOptions } from '../../-utils/appearance';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import {
  type ComponentDraft,
  componentDraftKey,
  draftKeys,
  forgetAllProjects,
  forgetProject,
  type PageDraft,
  readPageSession,
  type ThemeDraft,
  themeDraftKey,
  updateComponentDraft,
  updatePageSession,
  updateThemeDraft,
  updateVariableDraft,
  type VariableDraft,
  variableDraftKey,
} from '../../-utils/studio-session';
import { forgetPageHistories } from '../../projects/-utils/history';
import { noSplit } from '../../projects/-utils/split';
import {
  isStudioPath,
  resourceKey,
  type TabResource,
  tabHref,
  tabProject,
  tabResource,
} from './location';
import {
  createTabId,
  maxEntries,
  readStoredTabs,
  type StudioTab,
  storeTabs,
} from './storage';

export type { PageDraft, StudioTab };
/** Where the command menu opens what is chosen. */
export type CommandTarget = 'current' | 'new';
/** The keys the router stores on a browser history entry. */
type EntryState = { __TSR_key?: string; key?: string } | null | undefined;

const TabsContext = createContext<{
  tabs: StudioTab[];
  currentId: string | undefined;
  dirtyKeys: Set<string>;
  /** Whether a project has unsaved page or theme drafts. */
  hasDrafts: (projectId: string) => boolean;
  getDraft: (key: string) => PageDraft | undefined;
  setDraft: (key: string, draft: PageDraft | undefined) => void;
  /** Keeps a project's unsaved theme; undefined forgets it. */
  setThemeDraft: (projectId: string, draft: ThemeDraft | undefined) => void;
  /** Keeps a variable's unsaved query; undefined forgets it. */
  setVariableDraft: (
    projectId: string,
    variableId: string,
    draft: VariableDraft | undefined,
  ) => void;
  /** Keeps a component's unsaved changes; undefined forgets them. */
  setComponentDraft: (
    projectId: string,
    componentId: string,
    draft: ComponentDraft | undefined,
  ) => void;
  getSelection: (key: string) => string[] | undefined;
  setSelection: (key: string, selection: string[]) => void;
  /** Navigates the current tab without the unsaved-changes prompt. */
  navigate: (href: string) => Promise<void>;
  /**
   * Goes to `href` as a link would: to the tab that shows it, else where
   * links to it open, else in the current tab.
   */
  follow: (href: string) => Promise<void>;
  /** Opens a new tab after the current one and shows it. */
  openTab: (href: string) => Promise<void>;
  select: (id: string) => Promise<void>;
  /**
   * Whether a navigation to `href` switches tabs, so it leaves the current
   * tab's drafts in place. This includes browser Back and Forward to an
   * entry another tab showed, a resource another tab shows, and one that
   * opens links in a new tab.
   */
  isSwitching: (href: string) => boolean;
  discardProject: (projectId: string) => void;
  /** Whether closing a tab would forget its project's session. */
  isLastOfProject: (id: string) => boolean;
  close: (id: string) => Promise<void>;
  /**
   * Closes the tabs of something that was deleted. `instead` is shown if one
   * of them was, in the tab that has it already or else in that one.
   */
  closeDeleted: (
    isDeleted: (resource: TabResource) => boolean,
    instead: string,
  ) => Promise<void>;
  /** Reloads Studio without the browser's unsaved-changes prompt. */
  reload: () => void;
  closeAll: () => Promise<void>;
  /** Recently shown project resources, newest first. */
  recent: string[];
  commandOpen: boolean;
  commandTarget: CommandTarget;
  setCommandOpen: (open: boolean, target?: CommandTarget) => void;
  getBoardPosition: (key: string) => { x: number; y: number } | undefined;
  setBoardPosition: (key: string, position: { x: number; y: number }) => void;
} | null>(null);

/** A page's session from its `project/page` key. */
function pageSessionOf(key: string) {
  const [projectId = '', pageId = ''] = key.split('/');

  return readPageSession(projectId, pageId);
}

/** Studio navigation is never blocked here; only leaving the page is. */
function allowNavigation() {
  return false;
}

/** The key the router gives a browser history entry. */
function entryKey(state: EntryState) {
  return state?.__TSR_key ?? state?.key;
}

/** A same-origin Studio link that a click on `target` follows, if any. */
function studioLink(
  target: EventTarget | null,
  // The home screen is no tab.
  isShown: (pathname: string) => boolean = isStudioPath,
) {
  const link =
    target instanceof Element
      ? target.closest<HTMLAnchorElement>('a[href]')
      : null;

  if (
    !link ||
    link.target ||
    link.hasAttribute('download') ||
    // Tabs close on middle click rather than opening again.
    link.getAttribute('role') === 'tab' ||
    link.origin !== window.location.origin ||
    !isShown(link.pathname)
  ) {
    return undefined;
  }

  const url = new URL(link.href);

  // Project links carry the open split along. A new tab opens the resource
  // alone, unless the link is the one that opens it in split view.
  if (!link.hasAttribute('data-split-link')) {
    for (const key of Object.keys(noSplit)) {
      url.searchParams.delete(key);
    }
  }

  return `${url.pathname}${url.search}${url.hash}`;
}

export function StudioTabsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const location = useLocation();
  const [tabs, setTabs] = useState<StudioTab[]>(() =>
    location.pathname === '/'
      ? []
      : [{ id: 'initial', href: tabHref(location.href) }],
  );
  const [currentId, setCurrentId] = useState(() =>
    location.pathname === '/' ? undefined : 'initial',
  );
  const [recent, setRecent] = useState<string[]>(() =>
    tabProject(location.pathname) ? [tabHref(location.href)] : [],
  );
  const [command, setCommand] = useState<{
    open: boolean;
    target: CommandTarget;
  }>({ open: false, target: 'current' });
  const [dirtyKeys, setDirtyKeys] = useState(() => new Set<string>());
  const appearance = useQuery(appearanceQueryOptions);
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const switching = useRef(false);
  const preloading = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reloading = useRef(false);
  const restoring = useRef(false);
  // The tab that showed each history entry, so Back and Forward return to
  // that tab instead of replacing the current one.
  const entries = useRef<Record<string, string>>({});
  // Whether the browser is moving through history rather than navigating.
  const traversing = useRef(false);
  // Whether the navigation being resolved added a history entry. Redirects
  // replace the entry after, so they keep it.
  const pushing = useRef(false);
  // Set at once, so a navigation started right after knows its tab, and
  // so each change can be stored with the latest of both.
  const currentRef = useRef(currentId);
  const tabsRef = useRef(tabs);

  /** Keeps the tabs for a reload, once the stored ones have been read. */
  function persist() {
    if (restoring.current) {
      storeTabs({
        tabs: tabsRef.current,
        current: currentRef.current,
        entries: entries.current,
      });
    }
  }

  function updateTabs(update: (previous: StudioTab[]) => StudioTab[]) {
    tabsRef.current = update(tabsRef.current);
    setTabs(tabsRef.current);
    persist();
  }

  function setCurrent(id: string | undefined) {
    currentRef.current = id;
    setCurrentId(id);
    persist();
  }

  /** Brings back the tabs stored before a reload. */
  function restoreTabs() {
    const stored = readStoredTabs();
    entries.current = { ...stored?.entries, ...entries.current };
    // Nothing is stored until the stored tabs have been read.
    restoring.current = true;

    if (!stored?.tabs.length) {
      return;
    }

    const current = router.state.location;

    if (current.pathname === '/' || current.pathname.startsWith('/settings')) {
      const settings =
        current.pathname.startsWith('/settings') ||
        current.search.settings !== undefined;
      updateTabs(() => stored.tabs);
      // Settings can restore before or after their redirect to the masked start
      // page. Neither timing may replace a tab or forget which tab was current.
      setCurrent(
        settings && stored.tabs.some((tab) => tab.id === stored.current)
          ? stored.current
          : undefined,
      );

      return;
    }

    // The address bar names the current tab's resource, which may have
    // changed since the tabs were stored. A stored tab that shows it is the
    // current one, so the address never takes a second tab.
    const href = tabHref(current.href);
    const id =
      stored.tabs.find((tab) => resourceKey(tab.href) === resourceKey(href))
        ?.id ??
      stored.tabs.find((tab) => tab.id === stored.current)?.id ??
      createTabId();
    updateTabs(() =>
      stored.tabs.some((tab) => tab.id === id)
        ? stored.tabs.map((tab) => (tab.id === id ? { id, href } : tab))
        : [...stored.tabs, { id, href }],
    );
    setCurrent(id);
  }

  const restore = useEffectEvent(() => {
    if (restoring.current) {
      return;
    }

    restoreTabs();
    // The entry Studio opened on belongs to the tab it restored.
    remember(window.history.state);
    persist();
  });

  // Drafts and tabs outlive reloads in session storage. They are read after
  // hydration, because the server has no session storage.
  useEffect(() => {
    const keys = draftKeys();

    if (keys.length) {
      setDirtyKeys(new Set(keys));
    }

    restore();
  }, []);

  /** The open tab that showed a history entry, if it is still open. */
  function entryTab(state: EntryState) {
    const key = entryKey(state);
    const id = key ? entries.current[key] : undefined;

    return id && tabsRef.current.some((tab) => tab.id === id) ? id : undefined;
  }

  /** Another open tab that shows the resource at `href`, if any. */
  function showingTab(href: string) {
    const key = resourceKey(href);
    const current = tabsRef.current.find(
      (tab) => tab.id === currentRef.current,
    );

    // A change within the current tab's resource stays in it.
    if (current && resourceKey(current.href) === key) {
      return undefined;
    }

    return tabsRef.current.find((tab) => resourceKey(tab.href) === key)?.id;
  }

  /**
   * Where links to `href` open: the project's choice, else its workspace's,
   * else the person's own.
   */
  function linkTargetOf(href: string) {
    const resource = tabResource(href);
    const project =
      'projectId' in resource
        ? projects.data?.find((item) => item.id === resource.projectId)
        : undefined;
    // A project carries its workspace's choice, since people it is shared
    // with cannot list that workspace.
    const workspace =
      resource.kind === 'workspace'
        ? workspaces.data?.find((item) => item.id === resource.workspaceId)
        : undefined;

    return defaultLinkTarget({
      project: project?.linkTarget ?? null,
      workspace: project
        ? project.workspaceLinkTarget
        : (workspace?.linkTarget ?? null),
      user: appearance.data?.linkTarget ?? defaultAppearance.linkTarget,
    });
  }

  /**
   * Whether navigating to `href` leaves the current tab for a new one: it
   * leads to another resource, which opens links in a new tab.
   */
  function opensNewTab(href: string) {
    const current = tabsRef.current.find(
      (tab) => tab.id === currentRef.current,
    );

    if (!current || resourceKey(current.href) === resourceKey(href)) {
      return false;
    }

    return linkTargetOf(href) === 'new';
  }

  /**
   * The tab other than the current one that a finished navigation belongs
   * to. Back and Forward return to the tab that showed the entry. Other
   * navigation goes to the tab that shows its resource, else to a new tab
   * when the resource opens links in one, else stays in the current tab;
   * the current tab keeps what it showed when it does not. Switching tabs
   * has already chosen the tab.
   */
  function navigationTab(href: string, state: EntryState) {
    if (traversing.current) {
      return entryTab(state);
    }

    if (switching.current) {
      return undefined;
    }

    const showing = showingTab(href);

    if (showing) {
      return showing;
    }

    if (pushing.current && opensNewTab(href)) {
      return createTabId();
    }

    return undefined;
  }

  /** Records that the current tab shows a history entry. */
  function remember(state: EntryState) {
    const key = entryKey(state);

    if (!key || !currentRef.current) {
      return;
    }

    const next: Record<string, string> = {
      ...entries.current,
      [key]: currentRef.current,
    };
    const keys = Object.keys(next);

    for (const old of keys.slice(0, Math.max(0, keys.length - maxEntries))) {
      delete next[old];
    }

    entries.current = next;
  }

  // The browser asks before leaving while any page has a draft. Drafts
  // survive reloads, so a refresh Studio has already asked about goes ahead.
  const warnBeforeUnload = useCallback(() => !reloading.current, []);
  useBlocker({
    shouldBlockFn: allowNavigation,
    enableBeforeUnload: warnBeforeUnload,
    disabled: dirtyKeys.size === 0,
  });

  // Navigating shows the new location in the current tab, or in a new one
  // when none is open.
  const resolve = useEffectEvent(() => {
    const current = router.state.location;

    if (current.pathname === '/' || current.pathname.startsWith('/settings')) {
      switching.current = false;
      traversing.current = false;

      return;
    }

    const href = tabHref(current.href);
    const previousId = currentRef.current;
    const id =
      navigationTab(href, current.state) ?? currentRef.current ?? createTabId();
    traversing.current = false;
    pushing.current = false;

    if (currentRef.current !== id) {
      setCurrent(id);
    }

    remember(current.state);
    updateTabs((previous) => {
      if (previous.some((tab) => tab.id === id)) {
        return previous.map((tab) => (tab.id === id ? { id, href } : tab));
      }

      // A new tab opens after the one the navigation started in.
      const index = previous.findIndex((tab) => tab.id === previousId);

      if (index === -1) {
        return [...previous, { id, href }];
      }

      return [
        ...previous.slice(0, index + 1),
        { id, href },
        ...previous.slice(index + 1),
      ];
    });

    if (tabProject(current.pathname)) {
      setRecent((previous) =>
        [
          href,
          ...previous.filter((item) => resourceKey(item) !== resourceKey(href)),
        ].slice(0, 8),
      );
    }

    switching.current = false;
  });

  useEffect(() => router.subscribe('onResolved', () => resolve()), [router]);

  useEffect(
    () =>
      router.history.subscribe(({ action }) => {
        traversing.current =
          action.type !== 'PUSH' && action.type !== 'REPLACE';

        if (action.type === 'PUSH') {
          pushing.current = true;
        }

        if (traversing.current) {
          pushing.current = false;
        }
      }),
    [router],
  );

  function setDraft(key: string, draft: PageDraft | undefined) {
    const dirty =
      draft && JSON.stringify(draft.values) !== JSON.stringify(draft.baseline);

    const [projectId = '', pageId = ''] = key.split('/');
    updatePageSession(projectId, pageId, { draft: dirty ? draft : undefined });
    markDirty(key, !!dirty);
  }

  function setThemeDraft(projectId: string, draft: ThemeDraft | undefined) {
    updateThemeDraft(projectId, draft);
    markDirty(themeDraftKey(projectId), !!draft);
  }

  function setVariableDraft(
    projectId: string,
    variableId: string,
    draft: VariableDraft | undefined,
  ) {
    updateVariableDraft(projectId, variableId, draft);
    markDirty(variableDraftKey(projectId, variableId), !!draft);
  }

  function setComponentDraft(
    projectId: string,
    componentId: string,
    draft: ComponentDraft | undefined,
  ) {
    updateComponentDraft(projectId, componentId, draft);
    markDirty(componentDraftKey(projectId, componentId), !!draft);
  }

  function markDirty(key: string, dirty: boolean) {
    setDirtyKeys((previous) => {
      if (previous.has(key) === dirty) {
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

  /** An address of Studio as the router takes it. */
  function linkTo(href: string) {
    const url = new URL(href, window.location.origin);

    return {
      to: url.pathname as '/',
      search: router.options.parseSearch(url.search),
      hash: url.hash.slice(1),
    };
  }

  async function navigate(href: string) {
    await go(href, true);
  }

  async function follow(href: string) {
    await go(href, false);
  }

  /**
   * Shows `href`, as a switch between tabs that has chosen its tab, or as a
   * navigation that lets `resolve` choose one.
   */
  async function go(href: string, switchingTabs: boolean, replace = false) {
    switching.current = switchingTabs;
    traversing.current = false;

    // A tab's href is its whole location. Naming each current search key the
    // href leaves out as undefined stops search middlewares, such as the
    // project's split, from carrying them over.
    const { search, ...link } = linkTo(href);
    const cleared = Object.fromEntries(
      Object.keys(router.state.location.search).map((key) => [key, undefined]),
    );

    try {
      await router.navigate({
        ...link,
        search: { ...cleared, ...search },
        replace,
      });
    } finally {
      switching.current = false;
    }
  }

  async function openTab(href: string) {
    const key = resourceKey(href);
    const open = tabsRef.current.find((tab) => resourceKey(tab.href) === key);

    // A resource is shown by one tab, so opening it again shows that tab.
    // A link that asks for more than the resource, such as a panel or the
    // workspace editor, shows it there; a bare link leaves the tab as it
    // was. The link itself says so: a tab's saved address leaves out
    // passing state like panels.
    if (open) {
      const url = new URL(href, window.location.origin);

      if (!url.search && !url.hash) {
        await select(open.id);

        return;
      }

      setCurrent(open.id);
      await navigate(href);

      return;
    }

    const tab = { id: createTabId(), href: tabHref(href) };
    const index = tabsRef.current.findIndex(
      (item) => item.id === currentRef.current,
    );
    updateTabs((previous) =>
      index === -1
        ? [...previous, tab]
        : [...previous.slice(0, index + 1), tab, ...previous.slice(index + 1)],
    );
    setCurrent(tab.id);
    await navigate(href);
  }

  async function select(id: string) {
    const tab = tabs.find((item) => item.id === id);

    if (!tab) {
      return;
    }

    setCurrent(id);
    await navigate(tab.href);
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

  function isLastOfProject(id: string) {
    const projectId = tabProject(tabs.find((tab) => tab.id === id)?.href ?? '');

    return (
      !!projectId &&
      !tabs.some((tab) => tab.id !== id && tabProject(tab.href) === projectId)
    );
  }

  async function close(id: string) {
    const index = tabs.findIndex((tab) => tab.id === id);
    const next = tabs.filter((tab) => tab.id !== id);
    const projectId = tabProject(tabs[index]?.href ?? '');

    // A project's session is forgotten with the last tab that shows it,
    // drafts or not. Other tabs on the project keep its drafts.
    if (projectId && isLastOfProject(id)) {
      discardProject(projectId);
    }

    if (!next.length) {
      setCurrent(undefined);
      await navigate('/');
      updateTabs(() => []);

      return;
    }

    if (currentRef.current === id) {
      const neighbour = next[Math.max(0, index - 1)] ?? next[0];
      setCurrent(neighbour?.id);
      await navigate(neighbour?.href ?? '/projects');
    }

    updateTabs((previous) => previous.filter((tab) => tab.id !== id));
  }

  async function closeDeleted(
    isDeleted: (resource: TabResource) => boolean,
    instead: string,
  ) {
    const deleted = new Set(
      tabsRef.current
        .filter((tab) => isDeleted(tabResource(tab.href)))
        .map(({ id }) => id),
    );

    if (currentRef.current && deleted.has(currentRef.current)) {
      const showing = showingTab(instead);
      const shown = tabsRef.current.find((tab) => tab.id === showing);

      if (shown) {
        setCurrent(shown.id);
      } else {
        deleted.delete(currentRef.current);
      }

      // Going back does not lead to it either.
      await go(shown?.href ?? instead, true, true);
    }

    updateTabs((previous) => previous.filter((tab) => !deleted.has(tab.id)));
  }

  async function closeAll() {
    setCurrent(undefined);
    await navigate('/');
    forgetAllProjects();
    forgetPageHistories();
    setDirtyKeys(new Set());
    updateTabs(() => []);
  }

  // Ctrl-click, Cmd-click and middle-click on a Studio link open it in a new
  // Studio tab, as they would open a browser tab.
  // React events bubble through portals, so this covers menus too.
  function openLink(event: MouseEvent) {
    const modified =
      event.button === 1 ||
      (event.button === 0 && (event.ctrlKey || event.metaKey));
    const handled =
      event.defaultPrevented || event.nativeEvent.defaultPrevented;
    const href = modified && !handled && studioLink(event.target);

    if (href) {
      event.preventDefault();
      void openTab(href);
    }
  }

  // The links of the app's own code go through the router by themselves. Those
  // that a UI plugin draws are plain, and would load all of Studio again.
  function followLink(event: MouseEvent) {
    const isPlain =
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey;
    const handled =
      event.defaultPrevented || event.nativeEvent.defaultPrevented;
    const href =
      isPlain &&
      !handled &&
      studioLink(
        event.target,
        (pathname) => pathname === '/' || isStudioPath(pathname),
      );

    if (href) {
      event.preventDefault();
      void router.navigate(linkTo(href));
    }
  }

  /** Loads what such a link leads to before someone follows it. */
  function preloadLink({ target }: SyntheticEvent) {
    clearTimeout(preloading.current);

    if (target instanceof Element && target.closest('a[data-preload]')) {
      const href = studioLink(target);

      if (href) {
        preloading.current = setTimeout(
          () => void router.preloadRoute(linkTo(href)),
          50,
        );
      }
    }
  }

  return (
    <TabsContext
      value={{
        tabs,
        currentId,
        dirtyKeys,
        hasDrafts: (projectId) =>
          [...dirtyKeys].some((key) => key.startsWith(`${projectId}/`)),
        getDraft: (key) => pageSessionOf(key).draft,
        setDraft,
        setThemeDraft,
        setVariableDraft,
        setComponentDraft,
        getSelection: (key) => pageSessionOf(key).selection,
        setSelection: (key, selection) => {
          const [projectId = '', pageId = ''] = key.split('/');
          updatePageSession(projectId, pageId, { selection });
        },
        navigate,
        follow,
        openTab,
        select,
        isSwitching: (href) => {
          // During Back and Forward, the browser is already on the entry.
          const owner = entryTab(window.history.state);

          return (
            switching.current ||
            (!!owner && owner !== currentRef.current) ||
            (!traversing.current && (!!showingTab(href) || opensNewTab(href)))
          );
        },
        discardProject,
        isLastOfProject,
        close,
        closeDeleted,
        closeAll,
        reload: () => {
          reloading.current = true;
          window.location.reload();
        },
        recent,
        commandOpen: command.open,
        commandTarget: command.target,
        setCommandOpen: (open, target = 'current') =>
          setCommand((previous) => ({
            open,
            target: open ? target : previous.target,
          })),
        getBoardPosition: (key) => pageSessionOf(key).board,
        setBoardPosition: (key, board) => {
          const [projectId = '', pageId = ''] = key.split('/');
          updatePageSession(projectId, pageId, { board });
        },
      }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: delegates modified clicks on the Studio links inside; it adds no interaction of its own. */}
      <div
        className='contents'
        onClick={(event) => {
          openLink(event);
          followLink(event);
        }}
        onAuxClick={openLink}
        onMouseOver={preloadLink}
        onFocus={preloadLink}
        onTouchStart={preloadLink}
      >
        {children}
      </div>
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
