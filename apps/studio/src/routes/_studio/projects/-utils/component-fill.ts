import {
  findElement,
  type PageElement,
} from '@texivora/editor-plugin/elements';
import {
  type Component,
  type ComponentFill,
  type ComponentProp,
  type CopyNode,
  componentKey,
  type PageDocument,
  type PageNode,
  type PageSize,
} from '@texivora/kernel';
import type { ColumnType, QueryColumn } from '@texivora/queries';
import { propBindingSlots } from './component-props';
import { canDraw, canWrite } from './prop-elements';
import type { LinkableVariable } from './variables';

type ListFill = NonNullable<ComponentFill['list']>;

/** What an element of a plugin takes, which says what fits a prop. */
type TakingElement = Pick<PageElement, 'plugin' | 'fields'>;

/** How a list is stacked when a copy is first filled from one. */
const newList: ListFill = { direction: 'vertical', gap: 16 };

/** Whether a list needs room beside its first copy for more of them. */
function spreads(list: ListFill | undefined) {
  return (
    list !== undefined &&
    (list.direction === 'horizontal' || list.rows !== undefined)
  );
}

/**
 * The width a list with columns starts at when it had none of its own to
 * divide: room for every copy of a line at the size it was drawn.
 */
function gridWidth(root: PageNode, list: ListFill): PageSize {
  const columns = list.columns ?? 1;
  const gap = typeof list.gap === 'number' ? list.gap : 16;

  return root.width.mode === 'fixed'
    ? { mode: 'fixed', value: root.width.value * columns + gap * (columns - 1) }
    : { mode: 'fill' };
}

/** Columns whose stored value is not words to show. */
const wordless = new Set<ColumnType>(['image', 'link', 'reference']);

/** Whether each value that a prop gives an element of a plugin is an image. */
function givesImages(
  node: PageNode,
  prop: string,
  elements: readonly TakingElement[],
) {
  if (node.type !== 'plugin') {
    return [];
  }

  const fields = findElement(elements, node)?.fields ?? [];

  return Object.entries(node.data ?? {})
    .flatMap(([name, from]) =>
      'prop' in from && from.prop === prop
        ? fields.filter((field) => field.name === name)
        : [],
    )
    .map(({ type }) => type === 'image');
}

/** Whether a column's values can give a prop of the component its value. */
function fits(
  component: Pick<Component, 'design'>,
  prop: ComponentProp,
  type: ColumnType,
  elements: readonly TakingElement[],
) {
  const placements = propBindingSlots(component.design, prop);

  if (
    (placements.length === 0 && prop.kind === undefined) ||
    (placements.includes('text') && !wordless.has(type)) ||
    (type === 'image' && canDraw(component.design, prop)) ||
    (placements.includes('visible') && type === 'boolean')
  ) {
    return true;
  }

  if (!placements.includes('link')) {
    return false;
  }

  const users = component.design.nodes.flatMap((node) => [
    ...(node.bind?.link === prop.id ? [node.type === 'image'] : []),
    ...givesImages(node, prop.id, elements),
  ]);
  const draws = users.includes(true);
  const opens = users.includes(false);

  // An address can be a link field or plain text, such as a fixed value.
  return (
    (type === 'image' && (draws || !opens)) ||
    ((type === 'link' || type === 'text') && (opens || !draws))
  );
}

/**
 * The columns that can give a prop its value. An image that shows only the
 * prop can go back to being a text, so it also takes columns of words.
 */
export function fittingColumns(
  component: Pick<Component, 'design'>,
  prop: ComponentProp,
  columns: readonly QueryColumn[],
  elements: readonly TakingElement[],
) {
  const writes = canWrite(component.design, prop);

  return columns.filter(
    (column) =>
      fits(component, prop, column.type, elements) ||
      (writes && !wordless.has(column.type)),
  );
}

/**
 * A column for each prop that has an obvious one: the fitting column of the
 * same name, or for an image, link or yes or no, the only one that fits when
 * no other prop could take it. Other props keep the copy's own value.
 */
export function matchedColumns(
  component: Pick<Component, 'design' | 'props'>,
  columns: readonly QueryColumn[],
  elements: readonly TakingElement[],
): ComponentFill['props'] {
  const matched: ComponentFill['props'] = {};
  const taken = new Set<string>();

  for (const prop of component.props) {
    const column = columns.find(
      (item) =>
        componentKey(item.name) === componentKey(prop.name) &&
        fits(component, prop, item.type, elements),
    );

    if (column) {
      matched[prop.id] = { column: column.key };
      taken.add(column.key);
    }
  }

  const left = component.props.filter((prop) => {
    const slots = propBindingSlots(component.design, prop);

    return (
      (slots.includes('link') || slots.includes('visible')) && !matched[prop.id]
    );
  });

  for (const prop of left) {
    const [only, ...more] = columns.filter(
      (column) =>
        !taken.has(column.key) &&
        // Text is only an address when the builder says so.
        column.type !== 'text' &&
        fits(component, prop, column.type, elements),
    );
    const contested = left.some(
      (other) =>
        other !== prop && only && fits(component, other, only.type, elements),
    );

    if (only && more.length === 0 && !contested) {
      matched[prop.id] = { column: only.key };
    }
  }

  return matched;
}

function withCopy(
  document: PageDocument,
  id: string,
  change: (copy: CopyNode) => CopyNode,
): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === id && node.type === 'component' ? change(node) : node,
    ),
  };
}

function designRoot(component: Pick<Component, 'design'>) {
  return component.design.nodes.find((node) => node.parentId === null)!;
}

/**
 * A copy filled from a variable, with its props matched to the columns. One
 * already filled from a list keeps its stack for another list, and returns
 * to its main design's size for a single row.
 */
export function fillCopy(
  document: PageDocument,
  id: string,
  component: Component,
  { variable, columns, shape }: LinkableVariable,
  elements: readonly TakingElement[],
) {
  const props = matchedColumns(component, columns, elements);
  const current = document.nodes.find((node) => node.id === id);
  const list = current?.type === 'component' ? current.fill?.list : undefined;
  const filled = withCopy(document, id, (copy) => ({
    ...copy,
    fill: { variable: variable.id, props, ...(list && { list }) },
  }));

  return setCopyList(
    filled,
    id,
    component,
    shape === 'list' ? (list ?? newList) : undefined,
  );
}

/** A copy that shows its own values again. */
export function unfillCopy(
  document: PageDocument,
  id: string,
  component: Component,
) {
  return withCopy(
    setCopyList(document, id, component, undefined),
    id,
    (copy) => {
      const { fill: _, ...rest } = copy;

      return rest;
    },
  );
}

/**
 * Shows one copy per row in a stack, or without `list` only the first row.
 * A stack grows with its rows, and one going across spans its parent's stack
 * so its items wrap; a single copy returns to its main design's size.
 */
export function setCopyList(
  document: PageDocument,
  id: string,
  component: Component,
  list: ListFill | undefined,
) {
  const root = designRoot(component);

  return withCopy(document, id, (copy) => {
    if (!copy.fill) {
      return copy;
    }

    const { list: previous, ...fill } = copy.fill;

    if (!list) {
      return {
        ...copy,
        fill,
        ...(previous && { height: root.height }),
        ...(spreads(previous) && { width: root.width }),
      };
    }

    const parent = document.nodes.find((node) => node.id === copy.parentId);
    const flows =
      !copy.position &&
      parent?.type === 'rectangle' &&
      parent.layout.direction !== 'free';
    const turned = spreads(previous) !== spreads(list);
    // Columns of copies with a width of their own take just that room.
    const roomy = list.direction === 'horizontal' || root.width.mode === 'fill';
    const across =
      flows && roomy ? { mode: 'fill' as const } : { mode: 'hug' as const };

    const width = !turned ? copy.width : spreads(list) ? across : root.width;
    const divided = list.columns !== undefined && width.mode === 'hug';

    return {
      ...copy,
      fill: { ...fill, list },
      height: previous ? copy.height : { mode: 'hug' },
      width: divided ? gridWidth(root, list) : width,
    };
  });
}

/** Gives a prop its value from a column, or the copy's own without one. */
export function setFilledProp(
  document: PageDocument,
  id: string,
  prop: string,
  column: ComponentFill['props'][string] | undefined,
) {
  return withCopy(document, id, (copy) => {
    if (!copy.fill) {
      return copy;
    }

    const { [prop]: _, ...others } = copy.fill.props;

    return {
      ...copy,
      fill: {
        ...copy.fill,
        props: column ? { ...others, [prop]: column } : others,
      },
    };
  });
}
