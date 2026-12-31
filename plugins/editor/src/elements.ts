import {
  contributionsTo,
  type DrawnNode,
  drawUi,
  type FeaturePlugin,
  isVoidTag,
  type ResolvedView,
  resolveComponent,
  resolveView,
  uiPart,
} from '@texivora/plugin-sdk';
import { z } from 'zod';
import { type ElementPlace, editor } from './index';

/** An image of the project's library. */
type LibraryImage = { type: 'asset'; assetId: string };
type Value = string | number | boolean | LibraryImage;
type Values = Readonly<Record<string, Value>>;

/** What a page keeps of an element that a plugin draws. */
export type PlacedElement = {
  plugin: { name: string; author: string };
  props?: Values | undefined;
  /** What gives some of them another value, by their name. */
  data?: Readonly<Record<string, object>> | undefined;
  /** CSS of its own for each part. */
  css?: Readonly<Record<string, string>> | undefined;
};

/** One value that people can set of an element. */
export type ElementField = {
  name: string;
  label: string;
  isOptional: boolean;
} & (
  | { type: 'text' | 'number' | 'switch' | 'image' }
  | { type: 'choice'; options: readonly string[] }
);

/** What an element puts on a page, without any code. */
export type ElementDrawing = { html: string; styles: string[] };

function innermost(schema: object): object {
  return schema instanceof z.ZodOptional || schema instanceof z.ZodDefault
    ? innermost(schema.unwrap() as object)
    : schema;
}

function typeOf(schema: object) {
  if (schema instanceof z.ZodEnum) {
    return { type: 'choice' as const, options: schema.options.map(String) };
  }

  if (schema instanceof z.ZodString) {
    return {
      type: schema.meta()?.['isPageImage'] ? ('image' as const) : 'text',
    } as const;
  }

  if (schema instanceof z.ZodNumber) {
    return { type: 'number' as const };
  }

  return schema instanceof z.ZodBoolean
    ? { type: 'switch' as const }
    : undefined;
}

/** A prop that people can set, or nothing for one that takes code. */
function fieldOf(name: string, schema: object): ElementField[] {
  const inner = innermost(schema);
  const type = typeOf(inner);

  if (!type) {
    return [];
  }

  const { title } =
    (schema as z.ZodType).meta() ?? (inner as z.ZodType).meta() ?? {};

  return [
    {
      name,
      label: title ?? name,
      isOptional: inner !== schema,
      ...type,
    },
  ];
}

/**
 * One of the elements that a plugin brings, or nothing for a view that only
 * code can draw, as a site runs none.
 */
export function elementOf(
  from: FeaturePlugin,
  { view, ...place }: ElementPlace,
) {
  const { owner, props, css } = resolveView(from, view);

  if (owner.type !== 'ui' || !owner.render) {
    return undefined;
  }

  const fields = Object.entries(owner.props ?? {}).flatMap(([name, schema]) =>
    fieldOf(name, schema),
  );
  const plugin = {
    name: owner.name,
    author:
      typeof owner.author === 'string'
        ? owner.author
        : (owner.author?.['plugin'] ?? ''),
  };
  const names = new Set(fields.map(({ name }) => name));

  return {
    ...place,
    ui: owner,
    plugin,
    fields,
    parts: owner.parts ?? [],
    /** What it has when it is put on a page. */
    starts: {
      plugin,
      props: Object.fromEntries(
        Object.entries(props).filter(
          ([name, value]) => names.has(name) && value !== undefined,
        ),
      ) as Values,
      css: Object.fromEntries(Object.entries(css).filter(([, text]) => text)),
    } satisfies PlacedElement,
  };
}

export type PageElement = NonNullable<ReturnType<typeof elementOf>>;

/** Everything that these plugins bring for pages. */
export function elementsOf(plugins: readonly FeaturePlugin[]) {
  return plugins.flatMap((plugin) =>
    contributionsTo(plugin, editor, 'elements').flatMap(
      ({ value }) => elementOf(plugin, value) ?? [],
    ),
  );
}

/** What draws an element that is on a page. */
export function findElement<Found extends Pick<PageElement, 'plugin'>>(
  elements: readonly Found[],
  { plugin }: PlacedElement,
) {
  return elements.find(
    ({ plugin: { name, author } }) =>
      name === plugin.name && author === plugin.author,
  );
}

function escaped(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** The attributes whose name in HTML is not the one that code uses. */
const htmlNames: Readonly<Record<string, string>> = {
  htmlFor: 'for',
  tabIndex: 'tabindex',
};

function attributesHtml(
  attributes: Readonly<Record<string, string | number | boolean>>,
) {
  return Object.entries(attributes)
    .filter(([, value]) => value !== false)
    .map(([name, value]) => {
      const written = value === true ? '' : escaped(String(value));

      return ` ${htmlNames[name] ?? name}="${written}"`;
    })
    .join('');
}

function drawView(
  { owner, ...view }: ResolvedView,
  inside = '',
): ElementDrawing {
  if (owner.type !== 'ui' || !owner.render) {
    return { html: '', styles: [] };
  }

  const { nodes, styles } = drawUi(owner, view);
  const all = styles.map(({ css }) => css);

  function toHtml(node: DrawnNode): string {
    if (typeof node === 'string') {
      return escaped(node);
    }

    if (node.type === 'inside') {
      return inside;
    }

    const children = node.children.map(toHtml).join('');

    if (node.type === 'used') {
      const used = drawView(node.view, children);
      all.push(...used.styles);

      return used.html;
    }

    const { tag, attributes, className } = node;
    const start = `<${tag}${attributesHtml({ ...attributes, ...(className && { class: className }) })}>`;

    return isVoidTag(tag) ? start : `${start}${children}</${tag}>`;
  }

  return { html: nodes.map(toHtml).join(''), styles: [...new Set(all)] };
}

/** A value that a field takes, for one that only data has. */
function standIn(field: ElementField): Value {
  switch (field.type) {
    case 'image':
      return { type: 'asset', assetId: '' };
    case 'choice':
      return field.options[0] ?? '';
    case 'number':
      return 0;
    case 'switch':
      return false;
    default:
      return '';
  }
}

/** An element's values, with one for each it needs that data doesn't have yet. */
function valuesOf(
  { fields }: Pick<PageElement, 'fields'>,
  { props, data = {} }: Pick<PlacedElement, 'props' | 'data'>,
): Values {
  return {
    ...Object.fromEntries(
      fields
        .filter(({ name, isOptional }) => !isOptional && name in data)
        .map((field) => [field.name, standIn(field)]),
    ),
    ...props,
  };
}

/**
 * What an element puts on a page: HTML with every text escaped, and CSS that
 * only reaches its own parts. It throws for values that the plugin refuses.
 */
export function drawElement(
  { ui, fields }: Pick<PageElement, 'ui' | 'fields'>,
  { css, ...placed }: Pick<PlacedElement, 'props' | 'data' | 'css'>,
  /** Where an image of the library is shown from. */
  addressOf: (assetId: string) => string,
) {
  const texts = new Set(
    fields.filter(({ type }) => type === 'text').map(({ name }) => name),
  );

  function given(name: string, value: Value) {
    if (typeof value === 'object') {
      return addressOf(value.assetId);
    }

    // Data can have a number where the element shows words.
    return texts.has(name) ? String(value) : value;
  }

  const values = Object.fromEntries(
    Object.entries(valuesOf({ fields }, placed)).map(([name, value]) => [
      name,
      given(name, value),
    ]),
  );

  return drawView(resolveComponent(ui, uiPart, { ...values, css }));
}

/** What is wrong with an element, for whoever changed it. */
export function elementProblem(element: PageElement, placed: PlacedElement) {
  const props = valuesOf(element, placed);
  const unknown = Object.keys({ ...props, ...placed.data }).find(
    (name) => !element.fields.some((field) => field.name === name),
  );

  if (unknown !== undefined) {
    return `${element.label} has no value called ${unknown}.`;
  }

  // An address would have visitors load it from another site.
  const mistaken = element.fields.find(({ name, type }) => {
    const value = props[name];

    return (
      value !== undefined && (type === 'image') !== (typeof value === 'object')
    );
  });

  if (mistaken) {
    return mistaken.type === 'image'
      ? `${mistaken.label} takes an image of the library.`
      : `${mistaken.label} takes no image.`;
  }

  try {
    drawElement(element, placed, (assetId) => `/${assetId}`);

    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
