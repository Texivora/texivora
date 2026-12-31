import {
  type ElementField,
  findElement,
  type PageElement,
} from '@texivora/editor-plugin/elements';
import {
  shownInputs,
  type ValueSourceOffer,
} from '@texivora/editor-plugin/sources';
import { elementSources, type PageNode } from '@texivora/kernel';

/** The types of the values that an element of a plugin shows a prop as. */
export type PropTypes = (
  node: PageNode,
  prop: string,
) => ElementField['type'][];

/** Finds those types with what these plugins bring. */
export function propTypesFrom(
  elements: readonly Pick<PageElement, 'plugin' | 'fields'>[],
  sources: readonly ValueSourceOffer[],
): PropTypes {
  return (node, prop) => {
    const fields =
      node.type === 'plugin' ? (findElement(elements, node)?.fields ?? []) : [];

    return elementSources(node).flatMap(([name, from]) => {
      const field = fields.find((field) => field.name === name);
      const isShown = shownInputs(sources, from).some(
        (input) => 'prop' in input && input.prop === prop,
      );

      return field && isShown ? [field.type] : [];
    });
  };
}
