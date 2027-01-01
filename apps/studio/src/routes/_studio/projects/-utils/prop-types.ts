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
import { placeFields, textSources } from './element-places';

/** The types of the values that an element shows a prop as. */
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
    const image = node.type === 'image' ? node.links?.image : undefined;
    const given = [
      ...elementSources(node).map(([name, from]) => ({
        type: fields.find((field) => field.name === name)?.type,
        from,
      })),
      ...textSources(node).map((from) => ({
        type: placeFields.text.type,
        from,
      })),
      ...(image ? [{ type: placeFields.image.type, from: image }] : []),
      ...(node.visible
        ? [{ type: placeFields.visible.type, from: node.visible }]
        : []),
    ];

    return given.flatMap(({ type, from }) => {
      const isShown = shownInputs(sources, from).some(
        (input) => 'prop' in input && input.prop === prop,
      );

      return type && isShown ? [type] : [];
    });
  };
}
