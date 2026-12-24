import {
  type ActiveState,
  applyStateOverrides,
  type BuiltinState,
  type ElementState,
  type PageDocument,
  type PageNode,
  type StateOverride,
  type StatePreview,
  stateOverride,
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
  'sticky',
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
  sticky: false,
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

/**
 * Writes where an element is placed in a state: back to its base placement,
 * at a new place, or flowing in a stack it is placed freely in otherwise.
 */
function placeInState(override: StateOverride, from: PageNode, node: PageNode) {
  delete override.position;
  delete override.flow;

  if (node.position === undefined) {
    if (from.position !== undefined) {
      override.flow = true;
    }

    return;
  }

  if (!dequal(from.position, node.position)) {
    override.position = node.position;
  }
}

/** What Studio calls each built-in state. */
export const stateLabels: Record<BuiltinState, string> = {
  loading: 'Loading',
  error: 'Error',
  notFound: 'Not found',
  empty: 'Empty',
};

/**
 * How a chosen state is named in the URL and menus: a built-in state by its
 * kind, designed or not, and a custom state by its ID.
 */
export function stateChoiceKey(states: readonly ElementState[], state: string) {
  const design = states.find((item) => item.id === state);

  return design && design.kind !== 'custom' ? design.kind : state;
}

/**
 * Gives an element a design for a built-in state it shows automatically,
 * before the first edit made in it, with built-in designs before custom ones.
 */
export function designAutomaticState(
  document: PageDocument,
  owner: PageNode,
  kind: BuiltinState,
): { document: PageDocument; preview: StatePreview } {
  const id = crypto.randomUUID();
  const states = owner.states ?? [];
  const designed: PageNode = {
    ...owner,
    states: [
      ...states.filter((state) => state.kind !== 'custom'),
      { id, kind, name: stateLabels[kind] },
      ...states.filter((state) => state.kind === 'custom'),
    ],
  };

  return {
    document: {
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === owner.id ? designed : node,
      ),
    },
    preview: { owner: owner.id, state: id },
  };
}

/**
 * A chosen design's overrides applied after size classes, without writing
 * them to the source. Show in is left to the canvas, which knows every
 * element's state.
 */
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
      applyStateOverrides(document, node, { active, fallback: null }),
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

    const saved = original.stateOverrides?.[preview.state];
    const override: StateOverride = { ...saved };

    for (const field of [
      'width',
      'height',
      'position',
      'sticky',
      'rotation',
      'hidden',
    ] as const) {
      const defaultValue = fieldDefaults[field];

      if (
        dequal(previous[field] ?? defaultValue, node[field] ?? defaultValue)
      ) {
        continue;
      }

      if (field === 'position') {
        placeInState(override, from, node);
      } else if (
        dequal(from[field] ?? defaultValue, node[field] ?? defaultValue)
      ) {
        delete override[field];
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

    const checked = stateOverride.safeParse(compactOverride(override) ?? {});

    if (!checked.success) {
      return { error: 'This state change does not fit the element.' };
    }

    if (
      !dequal(compactOverride(checked.data), saved) &&
      !inside(next, node.id, preview.owner)
    ) {
      return {
        error:
          'Only the element whose state you are designing and what is inside it change in that state. Choose Automatic to edit the rest of the page.',
      };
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

/**
 * The first edit made in a built-in state shown automatically: gives the
 * element a design for it, in the saved page and the edited one, and writes
 * the edit into that design.
 */
export function editInAutomaticState(
  source: PageDocument,
  sized: PageDocument,
  shown: PageDocument,
  next: PageDocument,
  owner: PageNode,
  kind: BuiltinState,
) {
  const { document, preview } = designAutomaticState(source, owner, kind);
  const states = document.nodes.find((node) => node.id === owner.id)?.states;
  const designed = {
    ...next,
    nodes: next.nodes.map((node) =>
      node.id === owner.id ? { ...node, states } : node,
    ),
  };

  return editInElementState(document, sized, shown, designed, preview);
}

export function overriddenStateGroups(node: PageNode, id: string) {
  const override = node.stateOverrides?.[id];

  return (Object.keys(overrideGroups) as OverrideGroup[]).filter(
    (group) =>
      overrideGroups[group].some((field) => override?.[field] !== undefined) ||
      (group === 'position' && override?.flow),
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

      if (group === 'position') {
        delete override.flow;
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
