import { z } from 'zod';
import { mapActions } from './node-actions';
import {
  isPropLink,
  isValueSource,
  isWordLink,
  joinedWords,
  type PropLink,
  type SourceInput,
  sourceLinks,
  type TextTemplate,
  type ValueLink,
  type ValueSource,
} from './page-links';
import {
  type ComponentFill,
  type CopyNode,
  type ElementData,
  elementSources,
  emptyLayout,
  type FilledPart,
  type FilledValues,
  filledValues,
  type LinkValue,
  linkValue,
  nodeSources,
  type PageDocument,
  type PageNode,
  type PropValue,
  pageDocument,
  pageDocumentVersion,
  propId,
  propValue,
} from './pages';
import { formatValue } from './value-format';

/**
 * A project's components: reusable designs that pages place copies of. Each
 * has a main design, its own tree of page elements, and props that each copy
 * gives its own values. The project keeps one document of them, saved in
 * revisions as its variables are.
 */

/** The components document version Studio saves. */
export const componentsDocumentVersion = 1;

/** The most components a project has. */
export const maximumComponents = 100;

/** How deep copies inside main designs may nest. */
const maximumNesting = 4;

export const componentId = z.uuid();

/**
 * What a component or prop is called, in plain words such as `Post card`:
 * up to 40 letters, digits, spaces, hyphens and underscores, starting with
 * a letter.
 */
export const componentName = z
  .string()
  .trim()
  .regex(
    /^\p{L}[\p{L}\p{N} _-]{0,39}$/u,
    'Name it with up to 40 letters, digits, spaces, hyphens and underscores, starting with a letter.',
  );

/** The apps a component is offered in. Pages use their own app's components. */
export const componentScope = z
  .object({ apps: z.array(z.uuid()).min(1).max(50) })
  .strict();

/** A value that stands in for a prop while designing; never published. */
const propSample = propValue.optional();

/**
 * A value each copy gives the component: text, a link that an image draws
 * or an action opens, or whether part of the design shows.
 */
export const componentProp = z.union([
  z
    .object({
      id: propId,
      name: componentName,
      kind: z.undefined().optional(),
      default: propValue.nullable(),
      sample: propSample,
    })
    .strict(),
  z
    .object({
      id: propId,
      name: componentName,
      kind: z.literal('text'),
      default: z.string().max(2000),
      sample: propSample,
    })
    .strict(),
  z
    .object({
      id: propId,
      name: componentName,
      kind: z.literal('link'),
      default: linkValue.nullable(),
      sample: propSample,
    })
    .strict(),
  z
    .object({
      id: propId,
      name: componentName,
      kind: z.literal('visibility'),
      default: z.boolean(),
      sample: propSample,
    })
    .strict(),
]);

export const component = z
  .object({
    id: componentId,
    name: componentName,
    scope: componentScope,
    /** The main design: its root is the component's own box. */
    design: pageDocument,
    props: z.array(componentProp).max(40),
  })
  .strict();

export type Component = z.infer<typeof component>;
export type ComponentProp = z.infer<typeof componentProp>;
export type ComponentScope = z.infer<typeof componentScope>;

/** An element's words, linked values and props, when it has more than words. */
export function nodeTemplate(node: PageNode): TextTemplate | undefined {
  return node.type === 'text' || node.type === 'rectangle'
    ? node.links?.text
    : undefined;
}

/** The props that what gives an element its values looks at. */
export function elementProps(node: PageNode): PropLink[] {
  return nodeSources(node).flatMap((from) =>
    sourceLinks(from).filter((link) => isPropLink(link)),
  );
}

/** The props an element's text shows. */
export function textProps(node: PageNode): PropLink[] {
  return (nodeTemplate(node) ?? []).filter(isPropLink);
}

/** What is wrong with a component's bindings, if anything. */
function bindingIssue(item: Component) {
  const props = new Map(item.props.map((prop) => [prop.id, prop]));
  const ids = new Set<string>();
  const names = new Set<string>();

  for (const prop of item.props) {
    if (ids.has(prop.id) || names.has(componentKey(prop.name))) {
      return `Give each prop of ${item.name} its own name.`;
    }

    ids.add(prop.id);
    names.add(componentKey(prop.name));
  }

  for (const node of item.design.nodes) {
    const { link, visible } = node.bind ?? {};
    const texts = textProps(node);

    function accepts(id: string, kind: 'text' | 'link' | 'visibility') {
      const prop = props.get(id);

      return (
        prop !== undefined && (prop.kind === undefined || prop.kind === kind)
      );
    }

    if (texts.some(({ prop }) => !accepts(prop, 'text'))) {
      return `Text in ${item.name} must use a valid prop for the text placement.`;
    }

    if (link !== undefined && !accepts(link, 'link')) {
      return `Images and actions in ${item.name} must use a valid prop for the link placement.`;
    }

    if (elementProps(node).some(({ prop }) => !props.has(prop))) {
      return `What plugins draw or give in ${item.name} must use a prop that it has.`;
    }

    if (
      visible !== undefined &&
      (!accepts(visible, 'visibility') || node.parentId === null)
    ) {
      return `Visibility in ${item.name} must use a valid prop for that placement.`;
    }
  }

  return undefined;
}

export const componentsDocument = z
  .object({
    version: z.literal(componentsDocumentVersion),
    components: z.array(component).max(maximumComponents),
  })
  .strict()
  .superRefine((document, context) => {
    const ids = new Set<string>();
    const names = new Set<string>();

    for (const item of document.components) {
      if (ids.has(item.id)) {
        context.addIssue({
          code: 'custom',
          message: 'Give each component its own ID.',
        });
      }

      if (names.has(componentKey(item.name))) {
        context.addIssue({
          code: 'custom',
          message: `Two components are called ${item.name}. Rename one.`,
        });
      }

      ids.add(item.id);
      names.add(componentKey(item.name));

      const issue = bindingIssue(item);

      if (issue) {
        context.addIssue({ code: 'custom', message: issue });
      }
    }

    if (nestingIssue(document.components)) {
      context.addIssue({
        code: 'custom',
        message:
          'A component cannot contain itself, and copies nest at most four deep.',
      });
    }

    if (
      new TextEncoder().encode(JSON.stringify(document)).byteLength > 1048576
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Keep the project’s components under 1 MiB.',
      });
    }
  });

export type ComponentsDocument = z.infer<typeof componentsDocument>;

/** Whether copies inside main designs loop or nest too deep. */
function nestingIssue(components: readonly Component[]) {
  const byId = new Map(components.map((item) => [item.id, item]));

  function depth(id: string, path: ReadonlySet<string>): number {
    const item = byId.get(id);

    if (!item || path.has(id)) {
      return path.has(id) ? Number.POSITIVE_INFINITY : 0;
    }

    const inner = new Set([...path, id]);

    return (
      1 +
      Math.max(
        0,
        ...copiedComponents(item.design).map((child) => depth(child, inner)),
      )
    );
  }

  return components.some((item) => depth(item.id, new Set()) > maximumNesting);
}

/**
 * The key a name gives a component or prop: lowercase, with every run of
 * other characters as one underscore. Two never share a key.
 */
export function componentKey(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, '_')
    .replaceAll(/^_+|_+$/g, '');
}

/** A project without components yet. */
export function createComponentsDocument(): ComponentsDocument {
  return { version: componentsDocumentVersion, components: [] };
}

/** The components a page's copies name, each once. */
export function copiedComponents(document: Pick<PageDocument, 'nodes'>) {
  return [
    ...new Set(
      document.nodes.flatMap((node) =>
        node.type === 'component' ? [node.component] : [],
      ),
    ),
  ];
}

/** Whether a component is offered in an app. */
export function componentReaches(item: Component, partId: string) {
  return item.scope.apps.includes(partId);
}

/** The components an app's pages can place, by name. */
export function appComponents(document: ComponentsDocument, partId: string) {
  return document.components
    .filter((item) => componentReaches(item, partId))
    .toSorted((first, second) => first.name.localeCompare(second.name));
}

/**
 * The document without apps the project does not have. A component left in
 * none is offered nowhere, so the server refuses such a save.
 */
export function keepComponentScopes(
  document: ComponentsDocument,
  apps: ReadonlySet<string>,
): ComponentsDocument {
  return {
    ...document,
    components: document.components.map((item) => {
      const kept = item.scope.apps.filter((app) => apps.has(app));

      return { ...item, scope: { apps: kept } };
    }),
  };
}

/** A name like `name` that no component of the document has yet. */
export function freeComponentName(document: ComponentsDocument, name: string) {
  return freeName(
    document.components.map((item) => item.name),
    name,
  );
}

/** A name like `name` that none of `names` has yet. */
export function freeName(names: readonly string[], name: string) {
  const taken = new Set(names.map(componentKey));
  const base = name.trim().slice(0, 36).trim() || 'Component';

  if (!taken.has(componentKey(base))) {
    return base;
  }

  for (let number = 2; ; number += 1) {
    const candidate = `${base} ${number}`;

    if (!taken.has(componentKey(candidate))) {
      return candidate;
    }
  }
}

/** Each of a component's props with the value a copy gives it. */
export function copyValues(item: Component, copy: Pick<CopyNode, 'props'>) {
  return new Map<string, PropValue | null>(
    item.props.map((prop) => [prop.id, copy.props?.[prop.id] ?? prop.default]),
  );
}

function isLink(value: PropValue | null | undefined): value is LinkValue {
  return typeof value === 'object' && value !== null;
}

/**
 * A text with its props' values in place: words the copy gives, or the
 * column that fills the prop. A prop on its own without a value leaves the
 * element's own words; within a text it leaves nothing.
 */
function withPropText(
  node: PageNode,
  item: Pick<Component, 'design'> & Partial<Pick<Component, 'props'>>,
  values: ReadonlyMap<string, PropValue | null>,
  fill?: ComponentFill,
): PageNode {
  const template = nodeTemplate(node);

  if (
    !template?.some(
      (part) =>
        isPropLink(part) ||
        (isValueSource(part) && sourceLinks(part).some(isPropLink)),
    ) ||
    !('text' in node)
  ) {
    return node;
  }

  const props = new Map(item.props?.map((prop) => [prop.id, prop]));
  const { text, links } = node;
  const { text: _, ...others } = links ?? {};

  /** What the copy itself gives a prop. */
  function wordsOf({ prop, display }: PropLink) {
    const value = values.get(prop);

    if (typeof value === 'string' || typeof value === 'boolean') {
      return formatValue(String(value), 'text', display);
    }

    return template!.length === 1 ? text : formatValue(null, 'text', display);
  }

  function columnOf({ prop, display }: PropLink): ValueLink | undefined {
    const column = fill?.props[prop];

    return (
      column && {
        variable: fill.variable,
        ...column,
        ...((display || column.display) && {
          display: { ...display, ...column.display },
        }),
      }
    );
  }

  /** What a piece says before any data is read. */
  function ownWords(part: TextTemplate[number]) {
    if (isPropLink(part)) {
      return wordsOf(part);
    }

    if (isWordLink(part)) {
      return part.words;
    }

    // Until the plugin answers, a value on its own leaves the words too.
    if (isValueSource(part) && template!.length === 1) {
      return text;
    }

    return typeof part === 'string' ? part : '';
  }

  const parts = joinedWords(
    template.map((part) => {
      if (isValueSource(part)) {
        return sourceWithProps(part, values, fill);
      }

      return isPropLink(part) ? (columnOf(part) ?? wordsOf(part)) : part;
    }),
  );
  const drawn = template.map((part): FilledPart => {
    if (isValueSource(part)) {
      return sourceWithProps(part, values, fill);
    }

    if (!isPropLink(part)) {
      return part;
    }

    const prop = props.get(part.prop);
    const value = columnOf(part) ?? wordsOf(part);

    return {
      prop: part.prop,
      name: prop?.name ?? 'Missing prop',
      ...(value !== '' && { value }),
      ...(typeof prop?.sample === 'string' && {
        sample: formatValue(prop.sample, 'text', part.display),
      }),
    };
  });
  const linked = parts.some((part) => typeof part !== 'string');
  const kept = {
    ...others,
    ...(linked && { text: parts as TextTemplate }),
  };
  const { links: __, ...rest } = node;

  return withFilled(
    {
      ...rest,
      text: template.map(ownWords).join(''),
      ...(Object.keys(kept).length > 0 && { links: kept }),
    } as PageNode,
    { text: drawn },
  );
}

/** What a prop's value is to an element of a plugin, if it can use it. */
function elementValueOf(value: PropValue | null | undefined) {
  if (value === null || value === '') {
    return undefined;
  }

  return isLink(value) && value.type === 'url' ? value.url : value;
}

/** What a plugin gives, looking at a copy's values instead of its props. */
function sourceWithProps(
  source: ValueSource,
  values: ReadonlyMap<string, PropValue | null>,
  fill?: ComponentFill,
): ValueSource {
  return {
    ...source,
    inputs: Object.fromEntries(
      Object.entries(source.inputs).flatMap(([name, input]) => {
        const next = withSourceProps(input, values, fill);

        return next ? [[name, next]] : [];
      }),
    ),
  };
}

/**
 * What gives a value, with a copy's in place of the component's props, or
 * nothing if all it reads is a prop that the copy leaves empty.
 */
function withSourceProps(
  from: SourceInput,
  values: ReadonlyMap<string, PropValue | null>,
  fill?: ComponentFill,
): Exclude<SourceInput, PropLink> | undefined {
  if (isValueSource(from)) {
    return sourceWithProps(from, values, fill);
  }

  if (!('prop' in from)) {
    return from;
  }

  const column = fill?.props[from.prop];

  if (column) {
    return { variable: fill.variable, ...column };
  }

  const value = elementValueOf(values.get(from.prop));

  return value === undefined ? undefined : { value };
}

/**
 * An element with its props' values in place in all that plugins draw or
 * decide: those of the copy, or the columns that fill them. In an element of
 * a plugin, one without a value keeps the element's own.
 */
function withElementProps(
  node: PageNode,
  values: ReadonlyMap<string, PropValue | null>,
  fill?: ComponentFill,
): PageNode {
  if (elementProps(node).length === 0) {
    return node;
  }

  const visible = isValueSource(node.visible) && {
    visible: sourceWithProps(node.visible, values, fill),
  };

  if (node.type === 'image' && isValueSource(node.links?.image)) {
    const image = sourceWithProps(node.links.image, values, fill);

    return { ...node, ...visible, links: { ...node.links, image } };
  }

  if (node.type !== 'plugin') {
    return { ...node, ...visible };
  }

  const { data: _, ...rest } = node;
  const props = { ...node.props };
  const data: Record<string, ElementData> = {};

  for (const [name, from] of elementSources(node)) {
    const next = withSourceProps(from, values, fill);

    if (next && 'value' in next) {
      props[name] = next.value;
    } else if (next) {
      data[name] = next;
    }
  }

  return {
    ...rest,
    ...visible,
    props,
    ...(Object.keys(data).length > 0 && { data }),
  };
}

/**
 * A component's main design with a copy's prop values: texts read the
 * values, bound images and actions use the links, and bound elements show or
 * hide. Props that `fill` maps are left to their columns.
 */
export function applyProps(
  item: Pick<Component, 'design'> & Partial<Pick<Component, 'props'>>,
  values: ReadonlyMap<string, PropValue | null>,
  fill?: ComponentFill,
): PageDocument {
  return {
    ...item.design,
    nodes: item.design.nodes.map((node) => {
      const { link, visible } = node.bind ?? {};
      let next = withElementProps(
        withPropText(node, item, values, fill),
        values,
        fill,
      );

      if (link !== undefined) {
        const value = values.get(link);

        if (next.type === 'image' && isLink(value) && value.type === 'asset') {
          const { links, ...rest } = next;
          next = { ...rest, assetId: value.assetId };
        } else if (next.type !== 'image' && isLink(value)) {
          next =
            value.type === 'url'
              ? { ...next, action: { type: 'openUrl', url: value.url } }
              : next;
        }
      }

      const shown = visible === undefined ? undefined : values.get(visible);

      if (typeof shown === 'boolean') {
        next = { ...next, hidden: !shown };
      }

      return next;
    }),
  };
}

/**
 * A main design with the images, links and visibility a fill maps read from
 * their columns, as linked and filled values.
 */
function linkProps(design: PageDocument, fill: ComponentFill): PageDocument {
  function columnOf(prop: string | undefined): ValueLink | undefined {
    const column = prop === undefined ? undefined : fill.props[prop];

    return column && { variable: fill.variable, ...column };
  }

  return {
    ...design,
    nodes: design.nodes.map((node) => {
      const link = columnOf(node.bind?.link);
      const visible = columnOf(node.bind?.visible);
      let next = node;

      if (link && next.type === 'image') {
        next = { ...next, links: { ...next.links, image: link } };
      }

      return withFilled(next, {
        ...(link && next.type !== 'image' && { action: link }),
        ...(visible && { visible }),
        ...(visible && next.hidden && { hidden: true }),
      });
    }),
  };
}

/**
 * A main design as a copy with these values draws it, with what `fill` maps
 * left to its columns.
 */
export function filledDesign(
  item: Pick<Component, 'design'> & Partial<Pick<Component, 'props'>>,
  values: ReadonlyMap<string, PropValue | null>,
  fill?: ComponentFill,
): PageDocument {
  const design = applyProps(item, values, fill);

  return fill ? linkProps(design, fill) : design;
}

function withFilled(node: PageNode, added: FilledValues): PageNode {
  const filled = { ...filledValues(node), ...added };

  return Object.keys(filled).length > 0
    ? Object.assign({ ...node }, { filled })
    : node;
}

type ListFill = NonNullable<ComponentFill['list']>;

/**
 * The main design's root as one item of a filled list: as wide as a single
 * column, or its share of a line with columns, when the list has a width, and
 * otherwise its own size.
 */
function listItem(
  root: PageNode,
  copy: CopyNode,
  { direction, columns, rows }: ListFill,
): PageNode {
  const item = { ...root, parentId: copy.id };

  const fills =
    direction === 'horizontal' ? columns !== undefined : rows === undefined;

  if (!fills || copy.width.mode === 'hug') {
    return item;
  }

  return {
    ...item,
    width: { mode: 'fill' },
    overrides:
      item.overrides &&
      Object.fromEntries(
        Object.entries(item.overrides).map(([size, change]) => {
          const { width: _, ...kept } = change ?? {};

          return [size, kept];
        }),
      ),
  };
}

/**
 * The stack a copy filled from a list is drawn as. It takes the copy's
 * size, place, look and states; each row's item has the main design's own.
 */
function listBox(copy: CopyNode, item: Component, list: ListFill): PageNode {
  const across = list.direction === 'horizontal';
  const grid = across && list.columns !== undefined;

  const { component: _, props: __, fill: ___, ...own } = copy;

  return {
    ...own,
    type: 'rectangle',
    name: copy.name ?? item.name,
    text: '',
    appearance: { fill: 'transparent', ...copy.appearance },
    layout: {
      ...emptyLayout,
      direction: list.direction,
      gap: list.gap,
      // Cards that share a line are as tall as each other.
      align: grid || (!across && !list.rows) ? 'stretch' : 'start',
      wrap: across && list.wrap !== false,
      ...(grid && { columns: list.columns }),
      ...(across && list.wrap === false && { oneLine: true }),
      ...(!across && list.rows && { rows: list.rows }),
      ...(list.scroll && { scroll: true }),
      ...(list.clip && { clip: true }),
    },
  };
}

/**
 * A copy as the rectangle that shows it, and the elements of its main
 * design inside it, with IDs of their own on the page. A copy filled from a
 * list is a stack holding its main design once, which repeats for each row.
 */
export function expandCopy(
  copy: CopyNode,
  item: Component,
): { box: PageNode; nodes: PageNode[] } {
  const design = filledDesign(item, copyValues(item, copy), copy.fill);
  const list = copy.fill?.list;
  const root = design.nodes.find((node) => node.parentId === null)!;
  const prefix = `${copy.id}-`;

  function inner(id: string) {
    return id === root.id && !list ? copy.id : `${prefix}${id}`;
  }

  function moved(stored: PageNode): PageNode {
    // Bindings name this component's props, so they end with its design.
    const { bind: _, ...node } = mapActions(stored, (action) =>
      action.type === 'scrollTo'
        ? { ...action, nodeId: inner(action.nodeId) }
        : action,
    );

    return {
      ...node,
      id: inner(node.id),
      parentId: node.parentId === null ? null : inner(node.parentId),
      ...(node.states && {
        states: node.states.map((state) => ({
          ...state,
          id: `${prefix}${state.id}`,
        })),
      }),
      ...(node.stateOverrides && {
        stateOverrides: Object.fromEntries(
          Object.entries(node.stateOverrides).map(([id, value]) => [
            `${prefix}${id}`,
            value,
          ]),
        ),
      }),
      ...(node.showIn && {
        showIn: {
          owner: inner(node.showIn.owner),
          states: node.showIn.states.map((id) =>
            id === 'ready' ? id : `${prefix}${id}`,
          ),
        },
      }),
    } as PageNode;
  }

  const shownRoot = moved(root);
  const inside = design.nodes
    .filter((node) => node.parentId !== null)
    .map((node) => moved(node));
  const from = copy.fill && {
    from: {
      variable: copy.fill.variable,
      list: list !== undefined,
      ...(list?.limit && { limit: list.limit }),
    },
  };

  if (list) {
    return {
      box: withFilled(listBox(copy, item, list), { ...from }),
      nodes: [listItem(shownRoot, copy, list), ...inside],
    };
  }

  const box = {
    ...shownRoot,
    parentId: copy.parentId,
    name: copy.name ?? item.name,
    width: copy.width,
    height: copy.height,
    position: copy.position,
    sticky: copy.sticky,
    rotation: copy.rotation,
    hidden: copy.hidden,
    visible: copy.visible,
    appearance:
      copy.appearance || shownRoot.appearance
        ? { ...shownRoot.appearance, ...copy.appearance }
        : undefined,
    action: copy.action ?? shownRoot.action,
    loader: copy.loader ?? shownRoot.loader,
    showIn: copy.showIn,
    states: [...(copy.states ?? []), ...(shownRoot.states ?? [])],
    stateOverrides: { ...shownRoot.stateOverrides, ...copy.stateOverrides },
    overrides: mergedOverrides(shownRoot.overrides, copy.overrides),
  } as PageNode;

  return {
    box: withFilled(box, { ...filledValues(copy), ...from }),
    nodes: inside,
  };
}

/**
 * A copy's size-class changes over its design root's: the design's layout
 * and look, then the copy's own size, place and look.
 */
function mergedOverrides(
  design: PageNode['overrides'],
  copy: PageNode['overrides'],
): PageNode['overrides'] {
  const sizes = ['compact', 'medium', 'expanded'] as const;
  const merged = Object.fromEntries(
    sizes.flatMap((size) => {
      const own = design?.[size];
      const placed = copy?.[size];

      if (!own && !placed) {
        return [];
      }

      const appearance =
        own?.appearance || placed?.appearance
          ? { ...own?.appearance, ...placed?.appearance }
          : undefined;

      return [[size, { ...own, ...placed, ...(appearance && { appearance }) }]];
    }),
  );

  return Object.keys(merged).length > 0 ? merged : undefined;
}

/**
 * A page with every copy drawn as its component's main design, as published
 * sites show it. A copy of a component the project no longer has shows as an
 * empty box. Copies inside main designs expand too, up to four deep.
 */
export function expandCopies(
  document: PageDocument,
  components: readonly Component[],
): PageDocument {
  const byId = new Map(components.map((item) => [item.id, item]));
  let nodes = document.nodes;

  for (let depth = 0; depth <= maximumNesting; depth += 1) {
    if (!nodes.some((node) => node.type === 'component')) {
      break;
    }

    nodes = nodes.flatMap((node) => {
      if (node.type !== 'component') {
        return [node];
      }

      const item = byId.get(node.component);

      if (!item || depth === maximumNesting) {
        return [emptyBox(node)];
      }

      const { box, nodes: inside } = expandCopy(node, item);

      return [box, ...inside];
    });
  }

  return { ...document, nodes };
}

/** An empty box in a copy's place, for a component that is gone. */
function emptyBox(copy: CopyNode): PageNode {
  const { component: _, props: __, fill: ___, ...rest } = copy;

  return { ...rest, type: 'rectangle', text: '', layout: emptyLayout };
}

/** The element and everything inside it. */
function subtree(nodes: readonly PageNode[], id: string) {
  const ids = new Set([id]);
  let grown = true;

  while (grown) {
    grown = false;

    for (const node of nodes) {
      if (
        node.parentId !== null &&
        ids.has(node.parentId) &&
        !ids.has(node.id)
      ) {
        ids.add(node.id);
        grown = true;
      }
    }
  }

  return ids;
}

/**
 * State changes and visibility of only the states in `states`, owned by
 * the elements in `owners`.
 */
function keepStates(
  node: PageNode,
  states: ReadonlySet<string>,
  owners: (id: string) => boolean,
): PageNode {
  const { stateOverrides, showIn, ...rest } = node;
  const kept = Object.entries(stateOverrides ?? {}).filter(([id]) =>
    states.has(id),
  );

  return {
    ...rest,
    ...(kept.length > 0 && { stateOverrides: Object.fromEntries(kept) }),
    ...(showIn &&
      owners(showIn.owner) &&
      showIn.states.every((id) => id === 'ready' || states.has(id)) && {
        showIn,
      }),
  } as PageNode;
}

/**
 * Makes a component from one element of a page: the element and its
 * contents become the main design, and a copy takes the element's place
 * with the same ID, size and position. An element other than a plain
 * rectangle is wrapped in one, which becomes the design's root.
 */
export function makeComponent(
  page: PageDocument,
  nodeId: string,
  options: { id: string; name: string; partId: string },
): { page: PageDocument; component: Component } | null {
  const node = page.nodes.find((item) => item.id === nodeId);
  const parent = page.nodes.find((item) => item.id === node?.parentId);

  if (
    !node ||
    node.parentId === null ||
    node.type === 'component' ||
    (parent?.type === 'rectangle' && parent.operation)
  ) {
    return null;
  }

  const inside = subtree(page.nodes, nodeId);
  const designStates = new Set(
    page.nodes.flatMap((item) =>
      inside.has(item.id) ? (item.states ?? []).map((state) => state.id) : [],
    ),
  );
  const pageStates = new Set(
    page.nodes.flatMap((item) =>
      inside.has(item.id) ? [] : (item.states ?? []).map((state) => state.id),
    ),
  );
  const contents = page.nodes
    .filter((item) => inside.has(item.id) && item.id !== nodeId)
    .map((item) => keepStates(item, designStates, (id) => inside.has(id)));
  const own = keepStates(node, designStates, (id) => inside.has(id));
  const sizeOnly = Object.fromEntries(
    Object.entries(node.overrides ?? {}).flatMap(([size, change]) => {
      if (!change) {
        return [];
      }

      const { width, height, position, sticky, rotation, hidden } = change;
      const kept = { width, height, position, sticky, rotation, hidden };

      return Object.values(kept).some((value) => value !== undefined)
        ? [[size, JSON.parse(JSON.stringify(kept))]]
        : [];
    }),
  );
  const looks = Object.fromEntries(
    Object.entries(node.overrides ?? {}).flatMap(([size, change]) => {
      if (!change) {
        return [];
      }

      const { layout, appearance } = change;

      return layout || appearance
        ? [[size, JSON.parse(JSON.stringify({ layout, appearance }))]]
        : [];
    }),
  );
  const box = {
    position: undefined,
    sticky: undefined,
    rotation: undefined,
    hidden: undefined,
    visible: undefined,
    showIn: undefined,
    overrides: Object.keys(looks).length > 0 ? looks : undefined,
  };
  const plain = node.type === 'rectangle' && !node.operation;
  const design: PageNode[] = plain
    ? [{ ...own, ...box, parentId: null }, ...contents]
    : [
        {
          id: `${node.id}-box`,
          parentId: null,
          type: 'rectangle',
          width: node.width,
          height: node.height,
          text: '',
          layout: {
            direction: 'vertical',
            gap: 0,
            padding: { top: 0, right: 0, bottom: 0, left: 0 },
            align: 'stretch',
            justify: 'start',
            wrap: false,
          },
        },
        {
          ...own,
          ...box,
          parentId: `${node.id}-box`,
          width: { mode: 'fill' },
          height: { mode: 'fill' },
        },
        ...contents,
      ];
  const copy = keepStates(
    {
      id: node.id,
      parentId: node.parentId,
      type: 'component',
      component: options.id,
      ...(node.name && { name: node.name }),
      width: node.width,
      height: node.height,
      ...(node.position && { position: node.position }),
      ...(node.sticky && { sticky: node.sticky }),
      ...(node.rotation !== undefined && { rotation: node.rotation }),
      ...(node.hidden && { hidden: node.hidden }),
      ...(node.visible && { visible: node.visible }),
      ...(node.showIn && { showIn: node.showIn }),
      ...(node.stateOverrides && { stateOverrides: node.stateOverrides }),
      ...(Object.keys(sizeOnly).length > 0 && { overrides: sizeOnly }),
    },
    pageStates,
    (id) => !inside.has(id),
  );

  return {
    page: {
      ...page,
      nodes: page.nodes.flatMap((item) => {
        if (item.id === nodeId) {
          return [copy];
        }

        return inside.has(item.id) ? [] : [item];
      }),
    },
    component: {
      id: options.id,
      name: options.name,
      scope: { apps: [options.partId] },
      design: {
        version: pageDocumentVersion,
        nodes: JSON.parse(JSON.stringify(design)),
      },
      props: [],
    },
  };
}
