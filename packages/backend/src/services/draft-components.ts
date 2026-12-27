import { createHash } from 'node:crypto';
import {
  type Component,
  type CopyNode,
  componentKey,
  createPageDocument,
  freeName,
  type PageDocument,
} from '@texivora/kernel';
import type { DraftedComponent } from './draft-records';

/**
 * The project's components with those of a draft: its changes in place of what
 * they change, then its new ones. Changes to a component that was deleted
 * since are left out. The project can also have got one of the same name since
 * the agent chose it, so each keeps a name of its own.
 */
export function joinedComponents(
  saved: readonly Component[],
  drafted: readonly DraftedComponent[] = [],
): Component[] {
  const names = saved
    .filter((item) => !drafted.some(({ id }) => id === item.id))
    .map(({ name }) => name);
  const ofDraft = new Map<string, Component>();

  for (const { id, name, scope, props, design, base } of drafted) {
    const before = saved.find((item) => item.id === id);

    if (base !== undefined && !before) {
      continue;
    }

    const taken = names.map(componentKey).includes(componentKey(name));
    const own = taken ? freeName(names, name) : name;

    names.push(own);
    ofDraft.set(id, {
      id,
      name: own,
      scope: before?.scope ?? scope,
      props,
      design,
    });
  }

  return [
    ...saved.map((item) => ofDraft.get(item.id) ?? item),
    ...[...ofDraft.values()].filter(
      ({ id }) => !saved.some((item) => item.id === id),
    ),
  ];
}

/**
 * What an agent can change of a component, in short. The components of a
 * project share one revision, which says nothing about a single one.
 */
export function componentVersion({ name, props, design }: Component) {
  return createHash('sha256')
    .update(JSON.stringify([name, props, design]))
    .digest('hex');
}

/**
 * A page with only a copy of a component, to look at the component by itself.
 * It has the width and the values of the first copy on `pages`, so it shows
 * what people see there.
 */
export function componentPage(
  { id, name, props, design }: Component,
  pages: readonly { document: PageDocument }[],
) {
  const document = createPageDocument();
  const root = design.nodes.find(({ parentId }) => parentId === null)!;
  const copy = pages
    .flatMap(({ document: { nodes } }) => nodes)
    .find(
      (node): node is CopyNode =>
        node.type === 'component' && node.component === id,
    );
  const samples = props.flatMap(({ id: prop, sample }) =>
    sample === undefined ? [] : [[prop, sample] as const],
  );

  return {
    id,
    name,
    // Nothing links to it, and no page has an address like it.
    slug: id,
    title: '',
    description: '',
    document: {
      ...document,
      nodes: [
        ...document.nodes,
        {
          id: 'component',
          parentId: document.nodes[0]!.id,
          type: 'component' as const,
          component: id,
          width: copy?.width ?? root.width,
          height: copy?.height ?? root.height,
          props: { ...Object.fromEntries(samples), ...copy?.props },
        },
      ],
    } satisfies PageDocument,
  };
}
