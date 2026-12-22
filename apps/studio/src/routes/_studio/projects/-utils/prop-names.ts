import type { Component, PageDocument, PageNode } from '@texivora/kernel';

/** A copy whose empty values show their props' names. */
function nameEmptyValues(
  node: PageNode,
  components: ReadonlyMap<string, Component>,
): PageNode {
  if (node.type !== 'component' || !node.props) {
    return node;
  }

  const values = Object.entries(node.props);

  if (!values.some(([, value]) => value === '')) {
    return node;
  }

  const names = new Map(
    components
      .get(node.component)
      ?.props.map((prop) => [prop.id, prop.name] as const),
  );

  return {
    ...node,
    props: Object.fromEntries(
      values.map(([id, value]) => {
        const name = names.get(id);

        return [id, value === '' && name ? `{${name}}` : value];
      }),
    ),
  };
}

/**
 * A page and its components as the editor draws them: a text bound to a prop
 * without words shows the prop's name, so it is never placed out of sight.
 * `editing` is the component whose props are open; its texts always show it.
 */
export function showPropNames(
  document: PageDocument,
  components: readonly Component[],
  editing?: Component,
): { document: PageDocument; components: Component[] } {
  const drawn = components.map((saved) =>
    editing?.id === saved.id ? editing : saved,
  );
  const byId = new Map(drawn.map((item) => [item.id, item]));

  return {
    document: {
      ...document,
      nodes: document.nodes.map((node) => nameEmptyValues(node, byId)),
    },
    components: drawn.map((component) => {
      const names = new Map(
        component.props.map((prop) => [prop.id, prop.name]),
      );

      return {
        ...component,
        props: component.props.map((prop) =>
          prop.default === '' ? { ...prop, default: `{${prop.name}}` } : prop,
        ),
        design: {
          ...component.design,
          nodes: component.design.nodes.map((stored) => {
            const node = nameEmptyValues(stored, byId);
            const name = node.bind?.text && names.get(node.bind.text);

            return name &&
              'text' in node &&
              (component.id === editing?.id || !node.text)
              ? { ...node, text: `{${name}}` }
              : node;
          }),
        },
      };
    }),
  };
}
