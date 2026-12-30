import { describe, expect, it } from 'vite-plus/test';
import type { Component } from './components';
import {
  brokenCopy,
  brokenDesign,
  brokenLimit,
  propertyGroup,
} from './element-limits';
import { createPageDocument, type PageDocument, type PageNode } from './pages';

const everything = propertyGroup.options;
const root = createPageDocument().nodes[0]!;
const footer = {
  ...root,
  id: 'footer',
  parentId: root.id,
  name: 'Footer',
} as PageNode;
const text = {
  id: 'text',
  parentId: 'footer',
  type: 'text',
  variant: 'paragraph',
  text: 'All rights reserved',
  width: { mode: 'hug' },
  height: { mode: 'hug' },
} as PageNode;
const hero = { ...text, id: 'hero', parentId: root.id } as PageNode;

function page(...nodes: PageNode[]): PageDocument {
  return { ...createPageDocument(), nodes: [root, ...nodes] };
}

const before = page(hero, footer, text);
const whole = [{ elementId: 'footer', groups: everything }];

function changed(node: PageNode, change: object) {
  return { ...node, ...change } as PageNode;
}

describe('an element that has to stay as it is', () => {
  it('lets everything else change, and more be added around it', () => {
    const after = page(
      changed(hero, { text: 'New' }),
      { ...hero, id: 'more' },
      footer,
      text,
      { ...hero, id: 'last' },
    );

    expect(brokenLimit(before, after, whole)).toBeUndefined();
  });

  it.each([
    ['is deleted', page(hero)],
    ['is moved', page(footer, text, hero)],
    [
      'is taken into another one',
      page(hero, changed(footer, { parentId: 'x' }), text),
    ],
    ['holds something else', page(hero, footer, changed(text, { text: 'x' }))],
    ['loses something', page(hero, footer)],
    ['gets more', page(hero, footer, text, { ...text, id: 'more' })],
    ['is hidden', page(hero, changed(footer, { hidden: true }), text)],
    ['is on a deleted page', undefined],
  ])('is not kept when it %s', (_, after) => {
    expect(brokenLimit(before, after, whole)?.name).toBe('Footer');
  });

  it.each([
    ['text', { text: 'x' }],
    ['colors', { overrides: { compact: { appearance: { color: '#fff' } } } }],
    ['colors', { stateOverrides: { one: { appearance: { fill: '#fff' } } } }],
    ['size', { width: { mode: 'fill' } }],
    ['position', { rotation: 4 }],
    ['links', { action: { type: 'url', url: 'https://example.com' } }],
    ['rest', { variant: 'heading' }],
  ] as const)('keeps its %s, and only that', (group, change) => {
    const after = page(hero, footer, changed(text, change));
    const others = everything.filter((item) => item !== group);

    expect(
      brokenLimit(before, after, [{ elementId: 'footer', groups: [group] }]),
    ).toBeDefined();
    expect(
      brokenLimit(before, after, [{ elementId: 'footer', groups: others }]),
    ).toBeUndefined();
  });

  it.each(everything)(
    'keeps what is inside it when it keeps its %s',
    (group) => {
      const limits = [{ elementId: 'footer', groups: [group] }];

      expect(brokenLimit(before, page(hero, footer), limits)).toBeDefined();
      expect(
        brokenLimit(
          before,
          page(hero, footer, changed(text, { parentId: root.id })),
          limits,
        ),
      ).toBeDefined();
    },
  );

  it.each(everything)(
    'keeps what a plugin draws in it when it keeps its %s',
    (group) => {
      const badge = changed(text, {
        type: 'plugin',
        plugin: { name: 'Badge', author: 'Someone' },
        props: { text: 'New' },
      });
      const limits = [{ elementId: 'footer', groups: [group] }];

      for (const change of [
        { props: { text: 'Old' } },
        { css: { root: 'color: red;' } },
      ]) {
        expect(
          brokenLimit(
            page(hero, footer, badge),
            page(hero, footer, changed(badge, change)),
            limits,
          ),
        ).toBeDefined();
      }
    },
  );

  it('tells words from which of them are links', () => {
    const action = { type: 'openUrl', url: 'https://example.com' };
    const linked = (...parts: unknown[]) =>
      page(hero, footer, changed(text, { links: { text: parts } }));
    const all = linked({ words: 'All', action }, ' rights reserved');
    const rights = linked('All ', { words: 'rights', action }, ' reserved');

    for (const [old, now] of [
      [before, all],
      [all, rights],
      [all, before],
    ] as const) {
      expect(
        brokenLimit(old, now, [{ elementId: 'text', groups: ['text'] }]),
      ).toBeUndefined();
      expect(
        brokenLimit(old, now, [{ elementId: 'text', groups: ['links'] }]),
      ).toBeDefined();
    }
  });

  it('tells the same words in one place from those in another', () => {
    const action = { type: 'openUrl', url: 'https://example.com' };
    const here = { words: 'here', action };
    const [old, now, longer] = [
      [here, ' or here'],
      ['here or ', here],
      ['Not here, but ', here, ' or here'],
    ].map((parts) =>
      page(hero, footer, changed(text, { links: { text: parts } })),
    ) as [PageDocument, PageDocument, PageDocument];
    const limits = [{ elementId: 'text', groups: ['links'] as const }];

    expect(brokenLimit(old, now, limits)).toBeDefined();
    expect(brokenLimit(old, longer, limits)).toBeUndefined();
  });

  it('lets a list change how it is laid out when only its data stays', () => {
    const [old, now, other, fewer] = [
      { variable: 'posts', gap: 8 },
      { variable: 'posts', gap: 16 },
      { variable: 'people', gap: 8 },
      { variable: 'posts', gap: 8, limit: 1 },
    ].map(({ variable, ...list }) =>
      page(
        hero,
        footer,
        changed(text, {
          type: 'component',
          component: 'card',
          fill: {
            variable,
            props: {},
            list: { direction: 'vertical', ...list },
          },
        }),
      ),
    ) as [PageDocument, PageDocument, PageDocument, PageDocument];
    const limits = [{ elementId: 'text', groups: ['text'] as const }];

    expect(brokenLimit(old, now, limits)).toBeUndefined();
    expect(brokenLimit(old, other, limits)).toBeDefined();
    expect(brokenLimit(old, fewer, limits)).toBeDefined();
  });

  it('tells linked words from where they go', () => {
    const [old, now] = ['https://a.example', 'https://b.example'].map((url) =>
      page(
        hero,
        footer,
        changed(text, {
          links: {
            text: ['See ', { words: 'us', action: { type: 'url', url } }],
          },
        }),
      ),
    ) as [PageDocument, PageDocument];

    expect(
      brokenLimit(old, now, [{ elementId: 'text', groups: ['text'] }]),
    ).toBeUndefined();
    expect(
      brokenLimit(old, now, [{ elementId: 'text', groups: ['links'] }]),
    ).toBeDefined();
  });
});

describe('a copy in such an element', () => {
  const inner: Component = {
    id: 'inner',
    name: 'Badge',
    scope: { apps: ['app'] },
    design: page(changed(hero, { links: { text: [{ prop: 'label' }] } })),
    props: [{ id: 'label', name: 'Label', kind: 'text', default: 'Made here' }],
  };
  const outer: Component = {
    ...inner,
    id: 'outer',
    name: 'Bar',
    design: page({
      ...hero,
      type: 'component',
      component: 'inner',
    } as PageNode),
    props: [],
  };
  const document = page(footer, {
    ...text,
    type: 'component',
    component: 'outer',
  } as PageNode);

  it.each([
    ['its component is deleted', [inner]],
    [
      'a component inside that one changes',
      [outer, { ...inner, design: page(changed(hero, { text: 'x' })) }],
    ],
    [
      'the default of a prop changes',
      [
        outer,
        {
          ...inner,
          props: [{ ...inner.props[0]!, default: 'x' }],
        } as Component,
      ],
    ],
  ])('is not kept when %s', (_, after) => {
    expect(brokenCopy(document, whole, [outer, inner], after)?.name).toBe(
      'Footer',
    );
  });

  it('is kept when the text it gives itself hides the new default', () => {
    const copy = page(footer, {
      ...text,
      type: 'component',
      component: 'inner',
      props: { label: 'Ours' },
    } as PageNode);
    const after = {
      ...inner,
      props: [{ ...inner.props[0]!, default: 'x' }],
    } as Component;

    expect(brokenCopy(copy, whole, [inner], [after])).toBeUndefined();
  });

  it('is kept when its own size hides the new one of its component', () => {
    const after = {
      ...inner,
      design: {
        ...inner.design,
        nodes: inner.design.nodes.map((node) =>
          node.parentId === null
            ? changed(node, { width: { mode: 'fill' }, layout: { gap: 40 } })
            : node,
        ),
      },
    } as Component;
    const copy = page(footer, {
      ...text,
      type: 'component',
      component: 'inner',
    } as PageNode);

    expect(
      brokenCopy(
        copy,
        [{ elementId: 'footer', groups: ['size'] }],
        [inner],
        [after],
      ),
    ).toBeUndefined();
    expect(brokenCopy(copy, whole, [inner], [after])).toBeDefined();
  });

  it('keeps a text in its component from a new default, and only that', () => {
    const labelled = {
      ...inner,
      design: page(...inner.design.nodes.slice(1), footer, text),
    };
    const after = {
      ...labelled,
      props: [{ ...inner.props[0]!, default: 'x' }],
    } as Component;

    expect(
      brokenDesign(labelled, after, [{ elementId: 'hero', groups: ['text'] }]),
    ).toBeDefined();
    expect(brokenDesign(labelled, after, whole)).toBeUndefined();
  });

  it('lets its component change what the limit is not about', () => {
    const after = [
      outer,
      {
        ...inner,
        design: page(changed(inner.design.nodes[1]!, { rotation: 4 })),
      },
    ];

    expect(
      brokenCopy(
        document,
        [{ elementId: 'footer', groups: ['text'] }],
        [outer, inner],
        after,
      ),
    ).toBeUndefined();
  });
});
