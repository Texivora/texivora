import { describe, expect, it } from 'vite-plus/test';
import type { Component } from './components';
import { brokenCopy, brokenLock, propertyGroup } from './locks';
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

describe('a locked element', () => {
  it('lets everything else change, and more be added around it', () => {
    const after = page(
      changed(hero, { text: 'New' }),
      { ...hero, id: 'more' },
      footer,
      text,
      { ...hero, id: 'last' },
    );

    expect(brokenLock(before, after, whole)).toBeUndefined();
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
    expect(brokenLock(before, after, whole)?.name).toBe('Footer');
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
      brokenLock(before, after, [{ elementId: 'footer', groups: [group] }]),
    ).toBeDefined();
    expect(
      brokenLock(before, after, [{ elementId: 'footer', groups: others }]),
    ).toBeUndefined();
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
      brokenLock(old, now, [{ elementId: 'text', groups: ['text'] }]),
    ).toBeUndefined();
    expect(
      brokenLock(old, now, [{ elementId: 'text', groups: ['links'] }]),
    ).toBeDefined();
  });
});

describe('a copy in a locked element', () => {
  const inner: Component = {
    id: 'inner',
    name: 'Badge',
    scope: { apps: ['app'] },
    design: page(hero),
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

  it('lets its component change what the lock is not for', () => {
    const after = [
      outer,
      { ...inner, design: page(changed(hero, { rotation: 4 })) },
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
