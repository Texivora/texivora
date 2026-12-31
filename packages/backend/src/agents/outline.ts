import {
  type Component,
  type ComponentProp,
  type ElementData,
  isPropLink,
  isTokenRef,
  isValueSource,
  isWordLink,
  nodeActions,
  nodeTemplate,
  type PageAction,
  type PageAppearance,
  type PageDocument,
  type PageLayout,
  type PageNode,
  type PageSize,
  type PropLink,
  type PropValue,
  type TokenRef,
  templateText,
  treeOrder,
  type ValueLink,
  type ValueSource,
  type Variable,
} from '@texivora/kernel';
import { printQuery, type QueryCollection } from '@texivora/queries';

/** What gives the IDs in a page or a main design their names. */
export type OutlineNames = {
  components: readonly Component[];
  variables: readonly Variable[];
  collections: readonly QueryCollection[];
  /** The props of the component whose main design is described. */
  props?: readonly ComponentProp[];
};

type Rectangle = Extract<PageNode, { type: 'rectangle' }>;
type Copy = Extract<PageNode, { type: 'component' }>;

/** How much of a text an outline shows. */
const shownText = 80;

/** Words in quotes, cut when they are long. Line breaks stay escaped. */
export function quoted(words: string, most = shownText) {
  return words.length > most
    ? `${JSON.stringify(words.slice(0, most))}… (${words.length} characters)`
    : JSON.stringify(words);
}

function amount(value: number | string | TokenRef) {
  return isTokenRef(value) ? value.token : String(value);
}

function sizeText(size: PageSize) {
  const limits = [
    size.min === undefined ? '' : `min ${size.min}`,
    size.max === undefined ? '' : `max ${size.max}`,
  ].filter(Boolean);
  const limited = limits.length > 0 ? ` (${limits.join(', ')})` : '';

  switch (size.mode) {
    case 'fixed':
      return `${size.value}${limited}`;
    case 'relative':
      return `${size.percent}%${limited}`;
    default:
      return `${size.mode}${limited}`;
  }
}

/** Padding as CSS orders it, as short as it can be. */
function paddingText({ padding }: PageLayout) {
  const top = amount(padding.top);
  const right = amount(padding.right);
  const bottom = amount(padding.bottom);
  const left = amount(padding.left);

  if (top !== bottom || left !== right) {
    return [top, right, bottom, left].join(' ');
  }

  return top === right ? top : `${top} ${right}`;
}

function layoutText({ layout }: Rectangle) {
  const padding = paddingText(layout);

  return [
    amount(layout.gap) === '0' ? '' : `gap ${amount(layout.gap)}`,
    padding === '0' ? '' : `padding ${padding}`,
    layout.align === 'start' ? '' : `align ${layout.align}`,
    layout.justify === 'start' ? '' : `justify ${layout.justify}`,
    layout.contentWidth ? `contentWidth ${layout.contentWidth}` : '',
    layout.rows ? `rows ${layout.rows}` : '',
    layout.wrap ? 'wrap' : '',
    layout.oneLine ? 'oneLine' : '',
    layout.scroll ? 'scroll' : '',
    layout.clip ? 'clip' : '',
  ];
}

function appearanceText({ hover, ...look }: PageAppearance = {}) {
  return [
    ...Object.entries(look).map(([key, value]) =>
      value === undefined ? '' : `${key} ${amount(value)}`,
    ),
    hover ? 'changes on hover' : '',
  ];
}

/** What a direction makes of what is inside: a stack, a row or a grid. */
function directionText({
  direction,
  columns,
}: Pick<PageLayout, 'direction' | 'columns'>) {
  switch (direction) {
    case 'vertical':
      return 'stack';
    case 'horizontal':
      return columns ? `grid of ${columns}` : 'row';
    default:
      return 'free';
  }
}

function rectangleKind({ layout, isGroup, operation }: Rectangle) {
  if (operation) {
    return `${operation} of shapes`;
  }

  if (isGroup) {
    return 'group';
  }

  return directionText(layout);
}

/** A variable's data as someone would write it: SQL, a value or an address. */
export function variableSource(
  { source }: Variable,
  collections: readonly QueryCollection[],
) {
  switch (source.type) {
    case 'query':
      try {
        return printQuery(
          source.query as Parameters<typeof printQuery>[0],
          collections,
        );
      } catch {
        return 'a query that can no longer be read';
      }

    case 'value':
      return `the value ${JSON.stringify(source.value)}`;
    default:
      return `the page address, ${source.from} parameter ${source.name}`;
  }
}

/** Describes the elements of one document with the names of what they use. */
function createDescriber(document: PageDocument, names: OutlineNames) {
  const components = new Map(names.components.map((item) => [item.id, item]));
  const variables = new Map(names.variables.map((item) => [item.id, item]));
  const ownProps = new Map(names.props?.map((item) => [item.id, item.name]));
  const fields = new Map(
    names.collections.flatMap((collection) =>
      collection.fields.map((field) => [field.id, field.name]),
    ),
  );
  const states = new Map(
    document.nodes.flatMap((node) =>
      (node.states ?? []).map((state) => [state.id, state.name]),
    ),
  );

  function variableName(id: string) {
    return variables.get(id)?.name ?? 'missing variable';
  }

  /** What gives an element a value, whole if it has settings. */
  function sourceText(from: ElementData) {
    return isValueSource(from) ? JSON.stringify(from) : valueText(from);
  }

  /** A value among words, which names the plugin that gives it. */
  function partText(value: ValueLink | PropLink | ValueSource) {
    return isValueSource(value)
      ? `{${value.source.key} of ${value.source.plugin}}`
      : valueText(value);
  }

  function valueText(value: ValueLink | PropLink) {
    return 'prop' in value
      ? `{${ownProps.get(value.prop) ?? 'missing prop'}}`
      : `{${variableName(value.variable)}.${fields.get(value.column) ?? value.column}}`;
  }

  function stateNames(ids: readonly string[]) {
    return ids.map((id) => JSON.stringify(states.get(id) ?? id)).join(', ');
  }

  function actionText(action: PageAction) {
    switch (action.type) {
      case 'navigate':
        return `opens page ${action.pageId}`;
      case 'openUrl':
        return `opens ${quoted(action.url, 200)}`;
      case 'email':
        return `emails ${JSON.stringify(action.address)}`;
      case 'call':
        return `calls ${action.phone}`;
      case 'plugin':
        return `does ${JSON.stringify(action.action)} of plugin ${action.plugin}`;
      default:
        return `scrolls to ${action.nodeId}`;
    }
  }

  function wordsText(node: PageNode) {
    const template = nodeTemplate(node);

    if (template) {
      return `says ${quoted(templateText(template, partText))}`;
    }

    return 'text' in node && node.text ? `says ${quoted(node.text)}` : '';
  }

  function propText(value: PropValue) {
    if (typeof value === 'object') {
      return value.type === 'url' ? quoted(value.url, 200) : 'a library image';
    }

    return typeof value === 'string' ? quoted(value) : String(value);
  }

  /** What a copy gives its component's props, and the data that fills them. */
  function copyText({ component, props = {}, fill }: Copy) {
    const item = components.get(component);
    const given = (item?.props ?? []).flatMap(({ id, name }) => {
      const column = fill?.props[id];
      const own = props[id];

      if (column && fill) {
        return [
          `${name} = ${valueText({ variable: fill.variable, ...column })}`,
        ];
      }

      return own === undefined ? [] : [`${name} = ${propText(own)}`];
    });

    if (!fill) {
      return given;
    }

    const variable = JSON.stringify(variableName(fill.variable));

    if (!fill.list) {
      return [`filled from ${variable}`, ...given];
    }

    const { gap, limit, rows, wrap, scroll, clip } = fill.list;

    return [
      `one copy for each row of ${variable} in a ${directionText(fill.list)}`,
      limit ? `at most ${limit}` : '',
      amount(gap) === '0' ? '' : `gap ${amount(gap)}`,
      rows ? `rows ${rows}` : '',
      wrap === false ? 'wrap false' : '',
      scroll ? 'scroll' : '',
      clip ? 'clip' : '',
      ...given,
    ];
  }

  function kindText(node: PageNode) {
    switch (node.type) {
      case 'rectangle':
        return rectangleKind(node);
      case 'text':
        return node.variant;
      case 'component':
        return `copy of ${JSON.stringify(components.get(node.component)?.name ?? 'a deleted component')}`;
      case 'plugin':
        return `${node.plugin.name} of plugins`;
      default:
        return node.type;
    }
  }

  /** What an element shows, by its type. */
  function contentText(node: PageNode) {
    switch (node.type) {
      case 'rectangle':
        return [
          ...layoutText(node),
          node.list
            ? `repeats for each row of ${JSON.stringify(variableName(node.list.variable))}`
            : '',
          wordsText(node),
          node.links?.action ? `opens ${valueText(node.links.action)}` : '',
        ];
      case 'text':
        return [wordsText(node)];
      case 'image':
        return [
          node.links?.image ? `shows ${sourceText(node.links.image)}` : '',
          node.links?.alt
            ? `alt ${valueText(node.links.alt)}`
            : `alt ${quoted(node.alt)}`,
          `fit ${node.fit}`,
        ];
      case 'icon':
        return [
          node.icon.name,
          node.label ? `label ${quoted(node.label)}` : '',
        ];
      case 'component':
        return copyText(node);
      case 'plugin':
        return [
          ...Object.entries(node.props ?? {}).map(
            ([name, value]) =>
              `${name} = ${typeof value === 'number' ? value : propText(value)}`,
          ),
          ...Object.entries(node.data ?? {}).map(
            ([name, link]) => `${name} = ${sourceText(link)}`,
          ),
          ...Object.keys(node.css ?? {}).map((part) => `own css for ${part}`),
        ];
      default:
        return [];
    }
  }

  function placeText({ position, sticky, rotation }: PageNode) {
    return [
      position
        ? `placed at ${position.x}, ${position.y} from ${position.horizontal}, ${position.vertical}`
        : '',
      sticky ? 'stays in view' : '',
      rotation ? `rotation ${rotation}` : '',
    ];
  }

  /** Where an element differs: its size classes and its states. */
  function changesText(node: PageNode) {
    const sizes = Object.entries(node.overrides ?? {}).flatMap(
      ([size, change]) => {
        const changed = Object.keys(change ?? {});

        return changed.length > 0
          ? [`${size} changes ${changed.join(', ')}`]
          : [];
      },
    );
    const changedStates = Object.keys(node.stateOverrides ?? {});

    return [
      node.hidden ? 'hidden' : '',
      node.visible ? `shown only if ${sourceText(node.visible)} is true` : '',
      ...sizes,
      node.states?.length
        ? `has states ${stateNames(node.states.map(({ id }) => id))}`
        : '',
      changedStates.length > 0
        ? `changes in state ${stateNames(changedStates)}`
        : '',
      node.showIn
        ? `only in state ${stateNames(node.showIn.states)} of ${node.showIn.owner}`
        : '',
    ];
  }

  function bindingText({ bind }: PageNode) {
    return [
      bind?.link ? `link from ${valueText({ prop: bind.link })}` : '',
      bind?.visible ? `shown by ${valueText({ prop: bind.visible })}` : '',
    ];
  }

  function wordLinksText(node: PageNode) {
    return (nodeTemplate(node) ?? [])
      .filter(isWordLink)
      .map(({ words, action }) => `${quoted(words)} ${actionText(action)}`);
  }

  return function describe(node: PageNode) {
    const name = node.name ? ` ${JSON.stringify(node.name)}` : '';
    const details = [
      `width ${sizeText(node.width)}`,
      `height ${sizeText(node.height)}`,
      ...contentText(node),
      node.action ? actionText(node.action) : '',
      ...wordLinksText(node),
      ...bindingText(node),
      ...appearanceText(node.appearance),
      ...placeText(node),
      ...changesText(node),
    ].filter(Boolean);

    return `${node.id}${name} ${kindText(node)}: ${details.join(', ')}`;
  };
}

/**
 * A page or a main design as a short text: a line for each element, indented
 * under what holds it, with what an agent needs to find its way. Reading one
 * element in full has the rest.
 */
export function outlineDocument(document: PageDocument, names: OutlineNames) {
  const describe = createDescriber(document, names);
  const depths = new Map<string, number>();

  return treeOrder(document.nodes)
    .map((node) => {
      const depth =
        node.parentId === null ? 0 : (depths.get(node.parentId) ?? 0) + 1;
      depths.set(node.id, depth);

      return `${'  '.repeat(depth)}${describe(node)}`;
    })
    .join('\n');
}

/** One element with everything inside it, as stored, or nothing without it. */
export function elementsWithin(document: PageDocument, elementId: string) {
  const inside = new Set([elementId]);

  return treeOrder(document.nodes).filter((node) => {
    if (node.parentId !== null && inside.has(node.parentId)) {
      inside.add(node.id);
    }

    return inside.has(node.id);
  });
}
