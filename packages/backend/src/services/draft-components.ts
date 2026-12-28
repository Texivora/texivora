import {
  type Component,
  type CopyNode,
  componentKey,
  createPageDocument,
  freeName,
  type PageDocument,
} from '@texivora/kernel';
import { contentVersion, withDrafted } from './draft-overlay';
import type { DraftedComponent } from './draft-records';

/** The project's components as a draft adds, changes and deletes them. */
export function joinedComponents(
  saved: readonly Component[],
  drafted: readonly DraftedComponent[] = [],
  removed: readonly { id: string }[] = [],
): Component[] {
  return withDrafted(
    saved,
    drafted,
    { keyOf: componentKey, free: freeName },
    ({ id, name, scope, props, design }) => ({
      id,
      name,
      scope,
      props,
      design,
    }),
    removed,
  );
}

/** What an agent can change of a component, in short. */
export function componentVersion({ name, props, design }: Component) {
  return contentVersion(name, props, design);
}

/**
 * A page with only a copy of a component, to look at the component by itself.
 * It has the width, the values and the data of the first copy on `pages`, so
 * it shows what people see there.
 */
export function componentPage(
  { id, name, props, design }: Component,
  pages: readonly { id: string; document: PageDocument }[],
) {
  const document = createPageDocument();
  const root = design.nodes.find(({ parentId }) => parentId === null)!;
  const [first] = pages.flatMap((page) =>
    page.document.nodes
      .filter(
        (node): node is CopyNode =>
          node.type === 'component' && node.component === id,
      )
      .map((copy) => ({ copy, page })),
  );
  const { copy, page } = first ?? {};
  // A page made for each item has no item here to read data for.
  const fill = page?.document.itemsOf ? undefined : copy?.fill;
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
    dataOf: page?.id,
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
          ...(fill && { fill }),
        },
      ],
    } satisfies PageDocument,
  };
}
