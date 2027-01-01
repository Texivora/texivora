import type {
  ElementField,
  PageElement,
} from '@texivora/editor-plugin/elements';
import { findSource, sourceProblem } from '@texivora/editor-plugin/sources';
import {
  type ComponentProp,
  type ElementData,
  type ElementValue,
  isPropLink,
  isValueSource,
  type PluginNode,
  type SourceInput,
} from '@texivora/kernel';
import type { ColumnType } from '@texivora/queries';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { useValueSources } from '../../../-hooks/value-sources';
import { useComponentProps } from '../components/use-component-props';

/** What data has to be for a field, and which props of a component fit. */
export const fitting: Record<
  ElementField['type'],
  { types?: ColumnType[]; props: ComponentProp['kind'][] }
> = {
  text: {
    types: [
      'text',
      'long-text',
      'formatted',
      'number',
      'date',
      'datetime',
      'choice',
      'link',
    ],
    props: ['text', 'link'],
  },
  choice: { types: ['text', 'choice'], props: ['text'] },
  number: { types: ['number'], props: [] },
  switch: { types: ['boolean'], props: ['visibility'] },
  image: { types: ['image'], props: ['link'] },
};

/** What people call a value that was set in Studio. */
function plainName(value: ElementValue) {
  switch (typeof value) {
    case 'object':
      return 'An image';
    case 'boolean':
      return value ? 'Yes' : 'No';
    default:
      return String(value) || 'No text';
  }
}

/** What people call a value that something is read from. */
export function useValueName() {
  const variables = useLinkableVariables();
  const sources = useValueSources();
  const { props } = useComponentProps();

  return (from: SourceInput) => {
    if (isValueSource(from)) {
      const offer = findSource(sources, from);

      if (!offer) {
        return 'Missing plugin';
      }

      return offer.nameOf && !sourceProblem(sources, from)
        ? offer.nameOf(from.settings)
        : offer.label;
    }

    if ('value' in from) {
      return plainName(from.value);
    }

    if (isPropLink(from)) {
      return props.find(({ id }) => id === from.prop)?.name ?? 'Missing value';
    }

    return (
      variables
        .find(({ variable }) => variable.id === from.variable)
        ?.columns.find(({ key }) => key === from.column)?.name ??
      'Missing value'
    );
  };
}

/**
 * An element that takes one of its values from data, or no longer does. Its
 * own value stays, for rows without one. Only the words that a new element
 * starts with go, as nobody chose those.
 */
export function withLinkedField(
  node: PluginNode,
  { starts }: Pick<PageElement, 'starts'>,
  { name, isOptional }: ElementField,
  link: ElementData | undefined,
): PluginNode {
  const { data = {}, ...rest } = node;
  const { [name]: _, ...links } = data;
  const { [name]: own, ...props } = node.props ?? {};
  const next = link ? { ...links, [name]: link } : links;

  return {
    ...rest,
    props:
      link && isOptional && own === starts.props[name]
        ? props
        : { ...props, ...(own !== undefined && { [name]: own }) },
    ...(Object.keys(next).length > 0 && { data: next }),
  };
}
