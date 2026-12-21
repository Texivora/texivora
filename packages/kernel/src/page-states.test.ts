import { describe, expect, it } from 'vite-plus/test';
import {
  elementStateKinds,
  nodeLoader,
  removeElementState,
  resolvePageStates,
  resolveStateNode,
  type StateData,
} from './page-states';
import {
  createPageDocument,
  currentPageDocument,
  type PageDocument,
  type PageNode,
  pageDocument,
  pageDocumentVersion,
} from './pages';
import {
  conditionTruth,
  evaluateCondition,
  stateCondition,
  stateConditionFromTree,
} from './state-condition';

const variable = '00000000-0000-4000-8000-000000000001';

function checked(expression: unknown) {
  const parsed = stateConditionFromTree(expression);

  if (!parsed.success) {
    throw parsed.error;
  }

  return parsed.data;
}

/** A copy of a component filled from the list variable. */
function listCopy(states: NonNullable<PageNode['states']>): PageNode {
  return {
    id: 'card',
    parentId: 'root',
    type: 'component',
    component: '00000000-0000-4000-8000-0000000000c1',
    width: { mode: 'fill' },
    height: { mode: 'hug' },
    states,
    fill: { variable, props: {}, list: { direction: 'vertical', gap: 0 } },
  };
}

function design(): PageDocument {
  const page = createPageDocument();
  const root = page.nodes[0]!;

  if (root.type !== 'rectangle') {
    throw new Error('A page starts with a rectangle.');
  }

  return {
    ...page,
    nodes: [
      root,
      {
        ...root,
        id: 'card',
        parentId: root.id,
        states: [
          {
            id: 'archived',
            name: 'Archived',
            kind: 'custom',
            condition: checked({ type: 'value', value: true }),
          },
        ],
      },
      {
        id: 'title',
        parentId: 'card',
        type: 'text',
        text: 'Title',
        variant: 'paragraph',
        width: { mode: 'hug' },
        height: { mode: 'hug' },
      },
    ],
  };
}

describe('page states', () => {
  it('applies outer overrides first, inner overrides last, and state visibility', () => {
    const page = design();
    page.nodes[2] = {
      ...page.nodes[2]!,
      states: [
        {
          id: 'emphasis',
          name: 'Emphasis',
          kind: 'custom',
          condition: checked({ type: 'value', value: true }),
        },
      ],
      stateOverrides: {
        archived: { appearance: { color: '#ff0000' } },
        emphasis: { appearance: { color: '#0000ff' } },
      },
      showIn: { owner: 'card', states: ['archived'] },
    };
    expect(currentPageDocument.safeParse(page).success).toBe(true);
    const states = resolvePageStates(page, new Map());
    expect(
      resolveStateNode(page, page.nodes[2]!, states).appearance?.color,
    ).toBe('#0000ff');
    const forced = resolvePageStates(
      page,
      new Map(),
      {},
      { owner: 'card', state: 'ready' },
    );
    expect(resolveStateNode(page, page.nodes[2]!, forced).hidden).toBe(true);
    const removed = removeElementState(page, 'card', 'archived');
    expect(currentPageDocument.safeParse(removed).success).toBe(true);
    // Shown only in the removed state, the title goes with it.
    expect(removed.nodes.map((node) => node.id)).not.toContain('title');
  });

  it('finds loading before empty, and marks built-in states without a design', () => {
    const page = design();
    page.nodes[1] = listCopy([]);
    const empty = new Map<string, StateData>([
      [
        variable,
        {
          status: 'ready',
          shape: 'list',
          columns: [{ key: 'title' }],
          rows: [],
        },
      ],
    ]);
    expect(resolvePageStates(page, empty).active.get('card')).toEqual({
      id: 'empty',
      kind: 'empty',
      designed: false,
    });
    const loading = new Map<string, StateData>([
      [variable, { status: 'loading', shape: 'list', columns: [], rows: [] }],
    ]);
    expect(resolvePageStates(page, loading).active.get('card')).toMatchObject({
      kind: 'loading',
      designed: false,
    });
  });

  it('offers the built-in states that fit what an element shows', () => {
    const page = design();
    page.nodes[2] = {
      ...page.nodes[2]!,
      links: { text: [{ variable, column: 'title' }] },
    } as PageDocument['nodes'][number];

    expect(elementStateKinds(page, page.nodes[0]!, () => 'one')).toEqual([
      'loading',
      'error',
      'notFound',
    ]);
    expect(elementStateKinds(page, page.nodes[1]!, () => 'list')).toEqual([
      'loading',
      'error',
    ]);
    expect(
      elementStateKinds(design(), design().nodes[1]!, () => 'one'),
    ).toEqual([]);

    page.nodes[1] = listCopy([
      { id: 'gone', kind: 'notFound', name: 'Not found' },
    ]);
    expect(elementStateKinds(page, page.nodes[1]!, () => 'list')).toEqual([
      'loading',
      'error',
      'notFound',
      'empty',
    ]);
  });

  it('shows a built-in state chosen by its kind, designed or not', () => {
    const page = design();
    const automatic = resolvePageStates(
      page,
      new Map(),
      {},
      { owner: 'card', state: 'loading' },
    );
    expect(automatic.active.get('card')).toEqual({
      id: 'loading',
      kind: 'loading',
      designed: false,
    });

    page.nodes[1] = {
      ...page.nodes[1]!,
      states: [{ id: 'waiting', kind: 'loading', name: 'Loading' }],
    };
    expect(
      resolvePageStates(
        page,
        new Map(),
        {},
        { owner: 'card', state: 'loading' },
      ).active.get('card'),
    ).toEqual({ id: 'waiting', kind: 'loading', designed: true });
  });

  it('shows a container’s Loading design while its contents load, in place of theirs', () => {
    const page = design();
    page.nodes[2] = {
      ...page.nodes[2]!,
      links: { text: [{ variable, column: 'title' }] },
    } as PageDocument['nodes'][number];
    const loading = new Map<string, StateData>([
      [variable, { status: 'loading', shape: 'one', columns: [], rows: [] }],
    ]);

    // Without a design, only the linked text loads.
    let states = resolvePageStates(page, loading);
    expect(states.active.get('card')?.kind).not.toBe('loading');
    expect(states.active.get('title')).toMatchObject({
      kind: 'loading',
      designed: false,
    });

    page.nodes[1] = {
      ...page.nodes[1]!,
      states: [{ id: 'waiting', kind: 'loading', name: 'Loading' }],
    };
    states = resolvePageStates(page, loading);
    expect(states.active.get('card')).toEqual({
      id: 'waiting',
      kind: 'loading',
      designed: true,
    });
    expect(states.active.get('title')?.kind).toBe('ready');
  });

  it('takes the nearest loader, and a skeleton when none is chosen', () => {
    const page = design();
    expect(nodeLoader(page, page.nodes[2]!)).toEqual({ type: 'skeleton' });

    page.nodes[0] = {
      ...page.nodes[0]!,
      loader: { type: 'indicator', icon: 'spinner' },
    };
    expect(nodeLoader(page, page.nodes[2]!)).toEqual({
      type: 'indicator',
      icon: 'spinner',
    });

    page.nodes[1] = { ...page.nodes[1]!, loader: { type: 'skeleton' } };
    expect(nodeLoader(page, page.nodes[2]!)).toEqual({ type: 'skeleton' });
    expect(currentPageDocument.safeParse(page).success).toBe(true);
    expect(pageDocument.parse({ ...page, version: 11 }).version).toBe(
      pageDocumentVersion,
    );
  });

  it('removes a state with its overrides and leaves no empty fields behind', () => {
    const page = design();
    page.nodes[2] = {
      ...page.nodes[2]!,
      stateOverrides: { archived: { hidden: true } },
      showIn: { owner: 'card', states: ['archived', 'ready'] },
    };
    const removed = removeElementState(page, 'card', 'archived');
    expect(removed.nodes[1]).not.toHaveProperty('states');
    expect(removed.nodes[2]).not.toHaveProperty('stateOverrides');
    expect(removed.nodes[2]!.showIn).toEqual({
      owner: 'card',
      states: ['ready'],
    });
  });

  it('chooses the first matching custom state, evaluated per list row', () => {
    const page = design();
    page.nodes[1] = {
      ...page.nodes[1]!,
      states: [
        {
          id: 'archived',
          name: 'Archived',
          kind: 'custom',
          condition: checked({
            type: 'binary',
            operator: '=',
            left: { type: 'column', source: variable, column: 'status' },
            right: { type: 'value', value: 'archived' },
          }),
        },
        {
          id: 'other',
          name: 'Other',
          kind: 'custom',
          condition: checked({ type: 'value', value: true }),
        },
      ],
    };
    const data = new Map<string, StateData>([
      [
        variable,
        {
          status: 'ready',
          shape: 'list',
          columns: [{ key: 'status' }],
          rows: [['active'], ['archived']],
        },
      ],
    ]);
    expect(resolvePageStates(page, data).active.get('card')?.id).toBe('other');
    expect(
      resolvePageStates(page, data, { [variable]: 1 }).active.get('card')?.id,
    ).toBe('archived');
  });

  it('uses the nearest error design and only bubbles required missing rows', () => {
    const page = design();
    page.nodes[0] = {
      ...page.nodes[0]!,
      states: [{ id: 'page-error', kind: 'error', name: 'Error' }],
    };
    page.nodes[2] = {
      ...page.nodes[2]!,
      type: 'text',
      text: 'Title',
      variant: 'paragraph',
      links: { text: [{ variable, column: 'status' }] },
    };
    const data = new Map<string, StateData>([
      [variable, { status: 'error', shape: 'one', columns: [], rows: [] }],
    ]);
    const failed = resolvePageStates(page, data);
    expect(failed.active.get(page.nodes[0]!.id)?.id).toBe('page-error');
    expect(failed.fallback).toBeNull();
    data.set(variable, {
      status: 'ready',
      shape: 'one',
      columns: [],
      rows: [],
    });
    expect(resolvePageStates(page, data).fallback).toBeNull();
    data.set(variable, {
      status: 'ready',
      shape: 'one',
      columns: [],
      rows: [],
      required: true,
    });
    expect(resolvePageStates(page, data).fallback).toBe('notFound');
  });

  it('validates state ownership, unique IDs and legal geometry', () => {
    const page = design();
    page.nodes[0] = {
      ...page.nodes[0]!,
      stateOverrides: { archived: { hidden: true } },
    };
    expect(currentPageDocument.safeParse(page).success).toBe(false);
    const duplicate = design();
    duplicate.nodes[2] = {
      ...duplicate.nodes[2]!,
      states: duplicate.nodes[1]!.states,
    };
    expect(currentPageDocument.safeParse(duplicate).success).toBe(false);
    const old = { ...createPageDocument(), version: 10 };
    expect(pageDocument.parse(old).version).toBe(pageDocumentVersion);
  });

  it('keeps missing links as placeholders and gives error boundaries stable priority', () => {
    const page = design();
    const missing = '00000000-0000-4000-8000-000000000002';
    page.nodes[0] = {
      ...page.nodes[0]!,
      states: [
        { id: 'page-error', kind: 'error', name: 'Error' },
        { id: 'page-missing', kind: 'notFound', name: 'Not found' },
      ],
    };
    page.nodes[2] = {
      ...page.nodes[2]!,
      type: 'text',
      text: 'Title',
      variant: 'paragraph',
      links: { text: [{ variable, column: 'status' }] },
    };
    page.nodes.push({
      ...page.nodes[2]!,
      id: 'missing',
      links: { text: [{ variable: missing, column: 'status' }] },
    });
    expect(resolvePageStates(page, new Map()).active.get('title')?.kind).toBe(
      'ready',
    );
    const data = new Map<string, StateData>([
      [variable, { status: 'error', shape: 'one', columns: [], rows: [] }],
      [
        missing,
        {
          status: 'ready',
          shape: 'one',
          columns: [],
          rows: [],
          required: true,
        },
      ],
    ]);
    expect(
      resolvePageStates(page, data).active.get(page.nodes[0]!.id)?.id,
    ).toBe('page-error');
    [page.nodes[2], page.nodes[3]] = [page.nodes[3]!, page.nodes[2]!];
    expect(
      resolvePageStates(page, data).active.get(page.nodes[0]!.id)?.id,
    ).toBe('page-error');
  });
});

describe('condition values', () => {
  it('matches LIKE wildcards and boolean IS without regex or Unicode case folding', () => {
    function binary(
      operator: 'like' | 'is',
      left: string | number | null,
      right: string | boolean,
    ) {
      return evaluateCondition(
        {
          type: 'binary',
          operator,
          left: { type: 'value', value: left },
          right: { type: 'value', value: right },
        },
        () => null,
      );
    }

    expect(binary('like', 'Alice', 'a_i%')).toBe(true);
    expect(binary('like', 'Ä', 'ä')).toBe(false);
    expect(binary('like', '🌱', '_')).toBe(true);
    expect(binary('like', 'a'.repeat(2000), `${'%a'.repeat(400)}b`)).toBe(
      false,
    );
    expect(binary('is', 2, true)).toBe(true);
    expect(binary('is', 0, false)).toBe(true);
    expect(binary('is', null, false)).toBe(false);
  });

  it('preserves SQL NULL logic and bounds the schema', () => {
    expect(conditionTruth('hello')).toBe(false);
    expect(conditionTruth('2')).toBe(true);
    const condition = {
      type: 'binary',
      operator: 'and',
      left: { type: 'value', value: null },
      right: { type: 'value', value: false },
    } as const;
    expect(evaluateCondition(condition, () => null)).toBe(false);
    expect(
      stateCondition.safeParse({
        type: 'raw',
        text: 'globalThis.process.exit()',
      }).success,
    ).toBe(false);
    let deep: unknown = { type: 'value', value: true };

    for (let index = 0; index < 20; index += 1) {
      deep = { type: 'unary', operator: 'not', operand: deep };
    }

    expect(stateConditionFromTree(deep).success).toBe(false);
  });
});
