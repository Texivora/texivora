import { useLocation, useRouter } from '@tanstack/react-router';
import { useStudioTabs } from '../../../-components/tabs/state';
import { updatePageSession } from '../../../-utils/studio-session';
import {
  noSplit,
  type PaneResource,
  paneResource,
  type SplitLayoutId,
  type SplitSearch,
  type SplitZones,
  samePane,
  splitLayouts,
  splitSearch,
  splitSearchFor,
  splitZones,
} from '../../-utils/split';

// The `texivora-` prefix lets account cleanup remove sizes on sign-out.
const storagePrefix = 'texivora-split:';

/** The ID pane sizes are kept under, per Studio tab and layout. */
export function splitSizesId(tabId: string | undefined, layout: string) {
  return `${tabId ?? 'none'}-${layout}`;
}

/** The ID a split pane's zoom is kept under, per Studio tab and pane. */
export function paneZoomId(tabId: string | undefined, index: number) {
  return `${tabId ?? 'none'}-${index}`;
}

/** Session storage for divider sizes, which servers and blocked storage lack. */
export const splitSizesStorage = {
  getItem(key: string) {
    try {
      return window.sessionStorage.getItem(`${storagePrefix}${key}`);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      window.sessionStorage.setItem(`${storagePrefix}${key}`, value);
    } catch {
      // Storage is blocked; sizes last until the panes change.
    }
  },
};

/** Forgets the divider sizes kept for a layout in a tab. */
function forgetSizes(id: string) {
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(storagePrefix) && key.includes(`:${id}:`)) {
        window.sessionStorage.removeItem(key);
      }
    }
  } catch {
    // Storage is blocked; sizes were never kept.
  }
}

/** The pane to replace when something opens in split view. */
function inactiveZone(zones: SplitZones, slot: number) {
  // An empty zone is filled first. Otherwise, with two panes, the other
  // pane is the one focused before the current one.
  const empty = zones.findIndex((zone, index) => index !== slot && !zone);

  return empty === -1 ? zones.findIndex((_, index) => index !== slot) : empty;
}

/**
 * The split view of the current project tab, read from the URL, and the
 * navigation that changes it. The path is the focused pane.
 */
export function useSplit(projectId: string) {
  const router = useRouter();
  const tabs = useStudioTabs();
  const location = useLocation();
  const search = splitSearch.parse(location.search);
  const focused = paneResource(location.href);
  const zones = splitZones(search, focused);
  const layout = zones ? (search.layout ?? 'halves') : undefined;
  const slot = zones ? Math.min(search.slot ?? 0, zones.length - 1) : 0;

  /**
   * A link to `resource` with `split`. Ending a split names Page view, so a
   * default of split view does not open it again.
   */
  function href(resource: PaneResource, split: SplitSearch) {
    if (resource.kind === 'theme') {
      return router.buildLocation({
        to: '/projects/$projectId/$screen',
        params: { projectId, screen: 'theme' },
        search: split,
      }).href;
    }

    if (resource.kind === 'variable') {
      return router.buildLocation({
        to: '/projects/$projectId/data/variables/$variableId',
        params: { projectId, variableId: resource.variable },
        search: split,
      }).href;
    }

    if (resource.kind === 'page') {
      return router.buildLocation({
        to: '/projects/$projectId/apps/$partId/pages/$pageId',
        params: { projectId, partId: resource.part, pageId: resource.page },
        search: {
          ...split,
          ...(!split.layout && { canvas: 'page' as const }),
          // The editor keeps its inspector as it was, and the page on show
          // stays in preview when only the split changes.
          inspector: (location.search as { inspector?: 'open' | 'closed' })
            .inspector,
          view: samePane(resource, focused)
            ? (location.search as { view?: 'preview' }).view
            : undefined,
        },
      }).href;
    }

    return router.buildLocation({
      to: '/projects/$projectId/apps/$partId/releases',
      params: { projectId, partId: resource.part },
      search: {
        ...split,
        release: resource.kind === 'release' ? resource.release : undefined,
      },
    }).href;
  }

  /** Shows `next` with `focus` in its focused zone. */
  function show(next: SplitZones, focus: number, layoutId = layout) {
    const resource = next[focus];

    if (!resource || !layoutId) {
      return Promise.resolve();
    }

    return tabs.navigate(href(resource, splitSearchFor(layoutId, next, focus)));
  }

  /**
   * Focuses a pane. It can show another resource as it does, such as a
   * release chosen in its list, and select an element on its page.
   */
  function focus(
    index: number,
    { node, resource: shown }: { node?: string; resource?: PaneResource } = {},
  ) {
    const resource = shown ?? zones?.[index];

    if (!zones || !resource || (index === slot && !shown)) {
      return Promise.resolve();
    }

    if (node && resource.kind === 'page') {
      updatePageSession(projectId, resource.page, { selection: [node] });
    }

    const next = zones.map((zone, at) => (at === index ? resource : zone));

    return show(next, index);
  }

  /** Shows a resource in one zone. */
  function replace(index: number, resource: PaneResource) {
    if (!zones) {
      return Promise.resolve();
    }

    const next = zones.map((zone, at) => (at === index ? resource : zone));

    return show(next, slot);
  }

  /** Closes a pane. With one pane left, the split ends. */
  function close(index: number) {
    if (!zones) {
      return Promise.resolve();
    }

    const remaining = zones.filter((_, at) => at !== index);
    // Closing the focused pane beside empty ones ends the split on it.
    const kept =
      index === slot
        ? (remaining.find((zone) => zone) ?? zones[slot])
        : zones[slot];

    return kept ? tabs.navigate(href(kept, noSplit)) : Promise.resolve();
  }

  /** Starts a split with the current resource and `other`. */
  function start(
    other: PaneResource | null,
    layoutId: SplitLayoutId = 'halves',
  ) {
    if (!focused) {
      return other ? tabs.navigate(href(other, noSplit)) : Promise.resolve();
    }

    const count = splitLayouts[layoutId].sizes.length;
    const next: SplitZones = Array.from({ length: count }, (_, index) =>
      index === 0 ? focused : index === 1 ? other : null,
    );

    return show(next, 0, layoutId);
  }

  /**
   * Where opening a resource in split view leads: to the pane already
   * showing it, to the inactive pane showing it, or to a new split with it
   * on the right.
   */
  function openHref(resource: PaneResource) {
    if (!focused) {
      return href(resource, noSplit);
    }

    if (!zones || !layout) {
      return href(focused, splitSearchFor('halves', [focused, resource], 0));
    }

    const existing = zones.findIndex((zone) => samePane(zone, resource));

    if (existing !== -1) {
      return href(resource, splitSearchFor(layout, zones, existing));
    }

    const inactive = inactiveZone(zones, slot);
    const next = zones.map((zone, at) => (at === inactive ? resource : zone));

    return href(focused, splitSearchFor(layout, next, slot));
  }

  function open(resource: PaneResource) {
    return tabs.navigate(openHref(resource));
  }

  /** Switches to another layout; its divider sizes start fresh. */
  function setLayout(next: SplitLayoutId) {
    if (!zones) {
      return start(null, next);
    }

    forgetSizes(splitSizesId(tabs.currentId, next));

    const count = splitLayouts[next].sizes.length;
    const resized = Array.from(
      { length: count },
      (_, index) => zones[index] ?? null,
    );

    return show(resized, Math.min(slot, count - 1), next);
  }

  return {
    zones,
    layout,
    slot,
    focused,
    href,
    focus,
    replace,
    close,
    start,
    open,
    openHref,
    setLayout,
  };
}
