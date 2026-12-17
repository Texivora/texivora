import { linkedVariables } from './page-links';
import {
  type BuiltinState,
  type ElementState,
  type PageDocument,
  type PageNode,
  treeOrder,
} from './pages';
import { applyNodeOverride } from './size-classes';
import {
  conditionReferences,
  conditionTruth,
  evaluateCondition,
  type StateValue,
} from './state-condition';
import type { Variable } from './variables';

export type StateData = {
  status: 'loading' | 'error' | 'ready';
  shape: 'one' | 'list';
  columns: readonly { key: string }[];
  rows: readonly (readonly StateValue[])[];
  required?: boolean;
};
export type ActiveState = {
  id: string;
  kind: BuiltinState | 'custom' | 'ready';
  designed: boolean;
};
export type StatePreview = { owner: string; state: string };
export type ResolvedStates = {
  active: ReadonlyMap<string, ActiveState>;
  fallback: 'error' | 'notFound' | null;
};

const builtinOrder: BuiltinState[] = ['loading', 'error', 'notFound', 'empty'];
const ready: ActiveState = { id: 'ready', kind: 'ready', designed: true };

export function requiredVariable(
  variable: Variable,
  shape: StateData['shape'],
) {
  if (shape !== 'one') {
    return false;
  }

  if (variable.required && variable.required !== 'automatic') {
    return variable.required === 'required';
  }

  return (
    variable.source.type === 'query' &&
    Object.values(variable.source.inputs).some((input) => input.type === 'path')
  );
}

/** Reads a condition at the current list row, with missing values as SQL NULL. */
export function stateValue(
  data: ReadonlyMap<string, StateData>,
  rows: Readonly<Record<string, number>>,
  variable: string,
  column: string,
): StateValue {
  const value = data.get(variable);
  const index = value?.columns.findIndex((item) => item.key === column) ?? -1;

  return value?.rows[rows[variable] ?? 0]?.[index] ?? null;
}

/**
 * The state an element shows: the design it picked, otherwise the undesigned
 * built-in state it is in, otherwise Ready.
 */
function activeState(
  kind: BuiltinState | undefined,
  design: ElementState | undefined,
): ActiveState {
  if (design) {
    return { id: design.id, kind: design.kind, designed: true };
  }

  if (kind) {
    return { id: kind, kind, designed: false };
  }

  return ready;
}

/** Resolves ordered states and bubbles undesigned failures to the nearest design. */
export function resolvePageStates(
  document: PageDocument,
  data: ReadonlyMap<string, StateData>,
  rows: Readonly<Record<string, number>> = {},
  preview?: StatePreview,
  now?: Date,
): ResolvedStates {
  const active = new Map<string, ActiveState>();
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  let fallback: ResolvedStates['fallback'] = null;

  for (const node of treeOrder(document.nodes)) {
    const references = new Set([
      ...(node.type === 'circle' ? [] : linkedVariables(node.links ?? {})),
      ...(node.states ?? []).flatMap((state) =>
        state.kind === 'custom'
          ? conditionReferences(state.condition).map(
              (reference) => reference.variable,
            )
          : [],
      ),
    ]);
    const values = [...references].map((id) => data.get(id));
    const conditions: Record<BuiltinState, boolean> = {
      loading: values.some((value) => value?.status === 'loading'),
      error: values.some((value) => value?.status === 'error'),
      notFound: values.some(
        (value) =>
          value?.status === 'ready' &&
          value.shape === 'one' &&
          value.rows.length === 0,
      ),
      empty:
        node.type === 'rectangle' &&
        !!node.links?.list &&
        data.get(node.links.list.variable)?.status === 'ready' &&
        data.get(node.links.list.variable)?.rows.length === 0,
    };
    const kind = builtinOrder.find((candidate) => conditions[candidate]);
    const designed = kind && node.states?.find((state) => state.kind === kind);
    const custom =
      !kind &&
      node.states?.find(
        (state) =>
          state.kind === 'custom' &&
          conditionTruth(
            evaluateCondition(
              state.condition,
              (variable, column) => stateValue(data, rows, variable, column),
              now,
            ),
          ) === true,
      );
    active.set(node.id, activeState(kind, designed || custom || undefined));

    if (
      !designed &&
      (kind === 'error' ||
        (kind === 'notFound' &&
          values.some((value) => value?.required && value.rows.length === 0)))
    ) {
      let parent = nodes.get(node.parentId ?? '');
      let boundary = false;

      while (parent) {
        const state = parent.states?.find((state) => state.kind === kind);

        if (state) {
          const previous = active.get(parent.id);
          const priority =
            previous && previous.kind !== 'custom' && previous.kind !== 'ready'
              ? builtinOrder.indexOf(previous.kind)
              : builtinOrder.length;

          if (builtinOrder.indexOf(kind) < priority) {
            active.set(parent.id, { id: state.id, kind, designed: true });
          }

          boundary = true;
          break;
        }

        parent = nodes.get(parent.parentId ?? '');
      }

      if (!boundary) {
        fallback =
          kind === 'error' || fallback === 'error' ? 'error' : 'notFound';
      }
    }
  }

  if (preview) {
    const owner = nodes.get(preview.owner);
    const state = owner?.states?.find((item) => item.id === preview.state);

    if (owner && (state || preview.state === 'ready')) {
      active.set(
        owner.id,
        state ? { id: state.id, kind: state.kind, designed: true } : ready,
      );
    }
  }

  return { active, fallback };
}

/**
 * An element with the overrides of the states it and its parents are in,
 * applied after size classes, outer element first. Show in is left to
 * `resolveStateNode`.
 */
export function applyStateOverrides(
  document: PageDocument,
  node: PageNode,
  states: ResolvedStates,
): PageNode {
  const chain: PageNode[] = [node];
  let parent = document.nodes.find((item) => item.id === node.parentId);

  while (parent) {
    chain.unshift(parent);
    parent = document.nodes.find((item) => item.id === parent?.parentId);
  }

  let shown = node;

  for (const owner of chain) {
    const id = states.active.get(owner.id)?.id ?? 'ready';
    const override = node.stateOverrides?.[id];

    if (override) {
      const { flow, ...fields } = override;
      shown = applyNodeOverride(shown, fields);

      if (flow) {
        const { position: _position, ...flowing } = shown;
        shown = flowing as PageNode;
      }
    }
  }

  return shown;
}

/** An element as its states show it: their overrides, then Show in. */
export function resolveStateNode(
  document: PageDocument,
  node: PageNode,
  states: ResolvedStates,
): PageNode {
  let shown = applyStateOverrides(document, node, states);

  if (
    node.showIn &&
    !node.showIn.states.includes(
      states.active.get(node.showIn.owner)?.id ?? 'ready',
    )
  ) {
    shown = { ...shown, hidden: true };
  }

  return shown;
}

/** Removes a design and every reference to it, preserving the base document. */
export function removeElementState(
  document: PageDocument,
  owner: string,
  id: string,
): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      const { [id]: _removed, ...stateOverrides } = node.stateOverrides ?? {};
      const { showIn, states, stateOverrides: _overrides, ...rest } = node;
      const keptStates =
        node.id === owner ? states?.filter((state) => state.id !== id) : states;
      const kept = showIn?.states.filter((state) => state !== id);

      return {
        ...rest,
        ...(keptStates?.length && { states: keptStates }),
        ...(Object.keys(stateOverrides).length > 0 && { stateOverrides }),
        ...(showIn && kept?.length && { showIn: { ...showIn, states: kept } }),
      } as PageNode;
    }),
  };
}

/**
 * The page as every element's Ready state shows it, without what only
 * other states show. Static releases render this until published pages
 * resolve states from data.
 */
export function readyPageDocument(document: PageDocument): PageDocument {
  const left = new Set<string>();

  for (const node of treeOrder(document.nodes)) {
    if (
      left.has(node.parentId ?? '') ||
      (node.showIn && !node.showIn.states.includes('ready'))
    ) {
      left.add(node.id);
    }
  }

  if (left.size === 0) {
    return document;
  }

  return {
    ...document,
    nodes: document.nodes.filter((node) => !left.has(node.id)),
  };
}
