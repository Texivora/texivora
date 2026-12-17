import {
  type ActiveState,
  type NodeOverride,
  nodeOverride,
  type PageDocument,
  type PageNode,
  resolveStateNode,
  type StatePreview,
} from '@texivora/kernel';
import { dequal } from 'dequal';
import {
  appearanceChange,
  compactOverride,
  layoutChange,
  type OverrideGroup,
  overrideGroups,
} from './size-overrides';

const fields = [
  'width',
  'height',
  'position',
  'rotation',
  'hidden',
  'layout',
  'appearance',
] as const;

/** What a missing size field means. */
const fieldDefaults = {
  width: undefined,
  height: undefined,
  position: undefined,
  rotation: 0,
  hidden: false,
} as const;

/** Whether `id` is `ancestor` or sits somewhere inside it. */
function inside(document: PageDocument, id: string | null, ancestor: string) {
  let current = id;

  while (current) {
    if (current === ancestor) {
      return true;
    }

    current =
      document.nodes.find((node) => node.id === current)?.parentId ?? null;
  }

  return false;
}

/** A chosen design applied after size classes, without materializing it in the source. */
export function previewElementState(
  document: PageDocument,
  preview: StatePreview | undefined,
): PageDocument {
  if (!preview) {
    return document;
  }

  const state = document.nodes
    .find((node) => node.id === preview.owner)
    ?.states?.find((item) => item.id === preview.state);

  if (!state && preview.state !== 'ready') {
    return document;
  }

  const active = new Map<string, ActiveState>([
    [
      preview.owner,
      { id: preview.state, kind: state?.kind ?? 'ready', designed: true },
    ],
  ]);

  return {
    ...document,
    nodes: document.nodes.map((node) =>
      resolveStateNode(document, node, { active, fallback: null }),
    ),
  };
}

/** Writes differences into the chosen state's overrides; structure stays shared. */
export function editInElementState(
  source: PageDocument,
  sized: PageDocument,
  shown: PageDocument,
  next: PageDocument,
  preview: StatePreview,
):
  | { document: PageDocument; error?: undefined }
  | { document?: undefined; error: string } {
  const nodes: PageNode[] = [];

  for (const node of next.nodes) {
    const original = source.nodes.find((item) => item.id === node.id);
    const previous = shown.nodes.find((item) => item.id === node.id);
    const from = sized.nodes.find((item) => item.id === node.id);

    if (!original || !previous || !from) {
      // Added while designing a state: it shows only in that state.
      nodes.push(
        inside(next, node.parentId, preview.owner)
          ? {
              ...node,
              showIn: { owner: preview.owner, states: [preview.state] },
            }
          : node,
      );
      continue;
    }

    const override: NodeOverride = {
      ...original.stateOverrides?.[preview.state],
    };

    for (const field of [
      'width',
      'height',
      'position',
      'rotation',
      'hidden',
    ] as const) {
      const defaultValue = fieldDefaults[field];

      if (
        dequal(previous[field] ?? defaultValue, node[field] ?? defaultValue)
      ) {
        continue;
      }

      if (dequal(from[field] ?? defaultValue, node[field] ?? defaultValue)) {
        delete override[field];
      } else if (field === 'position' && node.position === undefined) {
        return {
          error:
            'Choose a position for this state, or reset its position override.',
        };
      } else {
        Object.assign(override, { [field]: node[field] ?? defaultValue });
      }
    }

    if (
      node.type === 'rectangle' &&
      previous.type === 'rectangle' &&
      from.type === 'rectangle' &&
      !dequal(node.layout, previous.layout)
    ) {
      override.layout = layoutChange(
        override.layout,
        previous.layout,
        node.layout,
        from.layout,
      );
    }

    if (!dequal(node.appearance, previous.appearance)) {
      const appearance = appearanceChange(
        node,
        override.appearance,
        previous.appearance,
        node.appearance,
        from.appearance,
        'in this state',
      );

      if (typeof appearance === 'string') {
        return { error: appearance };
      }

      override.appearance = appearance;
    }

    const checked = nodeOverride.safeParse(compactOverride(override) ?? {});

    if (!checked.success) {
      return { error: 'This state change does not fit the element.' };
    }

    const own: Record<string, unknown> = {
      ...node,
      overrides: original.overrides,
    };

    for (const field of fields) {
      const value = original[field as keyof PageNode];

      if (value === undefined) {
        delete own[field];
      } else {
        own[field] = value;
      }
    }

    const { [preview.state]: _previous, ...others } =
      original.stateOverrides ?? {};
    const compact = compactOverride(checked.data);
    nodes.push({
      ...own,
      stateOverrides: compact
        ? { ...others, [preview.state]: compact }
        : others,
    } as PageNode);
  }

  return { document: { ...next, nodes } };
}

export function overriddenStateGroups(node: PageNode, id: string) {
  const override = node.stateOverrides?.[id];

  return (Object.keys(overrideGroups) as OverrideGroup[]).filter((group) =>
    overrideGroups[group].some((field) => override?.[field] !== undefined),
  );
}

export function resetStateOverride(
  document: PageDocument,
  nodeId: string,
  stateId: string,
  group: OverrideGroup,
): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      if (node.id !== nodeId) {
        return node;
      }

      const override = { ...node.stateOverrides?.[stateId] };

      for (const field of overrideGroups[group]) {
        delete override[field];
      }

      const { [stateId]: _removed, ...others } = node.stateOverrides ?? {};
      const compact = compactOverride(override);

      return {
        ...node,
        stateOverrides: compact ? { ...others, [stateId]: compact } : others,
      };
    }),
  };
}
