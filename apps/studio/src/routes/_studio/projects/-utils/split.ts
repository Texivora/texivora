import { z } from 'zod';
import { tabResource } from '../../-components/tabs/location';

/**
 * Split view layouts. Each zone holds one pane, and sizes are percentages.
 * Version 1 has two panes side by side; the model takes more zones.
 */
export const splitLayouts = {
  halves: { label: 'Halves', sizes: [50, 50] },
  'two-thirds-left': { label: 'Two thirds left', sizes: [67, 33] },
  'two-thirds-right': { label: 'Two thirds right', sizes: [33, 67] },
} as const;

export type SplitLayoutId = keyof typeof splitLayouts;

export const splitLayoutIds = Object.keys(splitLayouts) as [
  SplitLayoutId,
  ...SplitLayoutId[],
];

/** A project resource a pane can show. */
export type PaneResource =
  | { kind: 'page'; part: string; page: string }
  | { kind: 'releases'; part: string }
  | { kind: 'release'; part: string; release: string }
  | { kind: 'theme' }
  | { kind: 'variable'; variable: string };

/** The zones of a split, in order. An empty zone shows a chooser. */
export type SplitZones = (PaneResource | null)[];

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const part = '[A-Za-z0-9_-]{1,64}';
const paneValue = new RegExp(
  `^(?:page:${part}:${uuid}|releases:${part}|release:${part}:${uuid}|theme|variable:${uuid})$`,
);
const maxZones = Math.max(
  ...Object.values(splitLayouts).map((layout) => layout.sizes.length),
);

/**
 * Search parameters describing a split. The path is the focused pane;
 * `panes` holds the other zones in order, and `slot` is the focused zone.
 */
export const splitSearch = z.object({
  layout: z.enum(splitLayoutIds).optional().catch(undefined),
  slot: z
    .number()
    .int()
    .min(0)
    .max(maxZones - 1)
    .optional()
    .catch(undefined),
  panes: z
    .array(z.string().regex(paneValue).nullable())
    .max(maxZones - 1)
    .optional()
    .catch(undefined),
});

export type SplitSearch = z.infer<typeof splitSearch>;

/** The split parameters, so navigation within a project keeps them. */
export const splitKeys = ['layout', 'slot', 'panes'] as const;

/** No split: every split parameter is removed. */
export const noSplit = {
  layout: undefined,
  slot: undefined,
  panes: undefined,
} satisfies SplitSearch;

export function encodePane(resource: PaneResource) {
  switch (resource.kind) {
    case 'page': {
      return `page:${resource.part}:${resource.page}`;
    }

    case 'releases': {
      return `releases:${resource.part}`;
    }

    case 'release': {
      return `release:${resource.part}:${resource.release}`;
    }

    case 'theme': {
      return 'theme';
    }

    case 'variable': {
      return `variable:${resource.variable}`;
    }
  }
}

export function decodePane(value: string | null): PaneResource | null {
  if (!value || !paneValue.test(value)) {
    return null;
  }

  const [kind, part = '', id = ''] = value.split(':');

  if (kind === 'theme') {
    return { kind };
  }

  if (kind === 'variable') {
    return { kind, variable: part };
  }

  if (kind === 'page') {
    return { kind, part, page: id };
  }

  return kind === 'release'
    ? { kind, part, release: id }
    : { kind: 'releases', part };
}

export function samePane(
  a: PaneResource | null | undefined,
  b: PaneResource | null | undefined,
) {
  return !!a && !!b && encodePane(a) === encodePane(b);
}

/** The resource a Studio link shows, if it can sit in a pane. */
export function paneResource(href: string): PaneResource | undefined {
  const resource = tabResource(href);

  if (resource.kind === 'page') {
    return { kind: 'page', part: resource.partId, page: resource.pageId };
  }

  if (resource.kind === 'screen' && resource.screen === 'theme') {
    return { kind: 'theme' };
  }

  if (resource.kind === 'variable') {
    return { kind: 'variable', variable: resource.variableId };
  }

  if (resource.kind === 'releases') {
    return resource.releaseId
      ? { kind: 'release', part: resource.partId, release: resource.releaseId }
      : { kind: 'releases', part: resource.partId };
  }

  return undefined;
}

/** The zones of the split in `search`, with `focused` in its zone. */
export function splitZones(
  search: SplitSearch,
  focused: PaneResource | undefined,
): SplitZones | undefined {
  if (!search.layout || !focused) {
    return undefined;
  }

  const count = splitLayouts[search.layout].sizes.length;
  const others = (search.panes ?? []).map(decodePane);
  const slot = Math.min(search.slot ?? 0, count - 1);
  const zones: SplitZones = [...others];
  zones.splice(slot, 0, focused);

  return Array.from({ length: count }, (_, index) => zones[index] ?? null);
}

/** The search parameters for `zones` with the pane in `slot` focused. */
export function splitSearchFor(
  layout: SplitLayoutId,
  zones: SplitZones,
  slot: number,
): SplitSearch {
  return {
    layout,
    slot,
    panes: zones
      .filter((_, index) => index !== slot)
      .map((zone) => (zone ? encodePane(zone) : null)),
  };
}

/** A link to a pane's resource, without split parameters. */
export function paneHref(projectId: string, resource: PaneResource) {
  if (resource.kind === 'theme') {
    return `/projects/${projectId}/theme`;
  }

  if (resource.kind === 'variable') {
    return `/projects/${projectId}/data/variables/${resource.variable}`;
  }

  const app = `/projects/${projectId}/apps/${resource.part}`;

  switch (resource.kind) {
    case 'page': {
      return `${app}/pages/${resource.page}`;
    }

    case 'releases': {
      return `${app}/releases`;
    }

    case 'release': {
      return `${app}/releases?release=${resource.release}`;
    }
  }
}

/** How a zone is named for assistive technology, such as "Left". */
export function zoneName(index: number, count: number) {
  return count === 2 ? (index === 0 ? 'Left' : 'Right') : `Pane ${index + 1}`;
}
