import {
  type ComponentProp,
  isPropLink,
  type PageDocument,
  type PageNode,
  textProps,
} from '@texivora/kernel';

type TextNode = Extract<PageNode, { type: 'text' }>;
type ImageNode = Extract<PageNode, { type: 'image' }>;

/** Whether an element is a text of one prop and no words of its own. */
function isPropText(node: PageNode, prop: string): node is TextNode {
  const parts = node.type === 'text' ? node.links?.text : undefined;
  const [part] = parts ?? [];

  return (
    parts?.length === 1 &&
    typeof part === 'object' &&
    isPropLink(part) &&
    part.prop === prop &&
    !node.bind?.link
  );
}

/** Whether an element is an image that has only a prop to show. */
function isPropImage(node: PageNode, prop: string): node is ImageNode {
  return node.type === 'image' && !node.assetId && node.bind?.link === prop;
}

/** Whether the texts that show a prop can become images of it. */
export function canDraw(design: PageDocument, prop: ComponentProp) {
  const users = design.nodes.filter((node) =>
    textProps(node).some((part) => part.prop === prop.id),
  );

  return (
    prop.kind === undefined &&
    users.length > 0 &&
    users.every((node) => isPropText(node, prop.id))
  );
}

/** Whether the images that show a prop can become texts of it. */
export function canWrite(design: PageDocument, prop: ComponentProp) {
  const users = design.nodes.filter((node) => node.bind?.link === prop.id);

  return (
    prop.kind === undefined &&
    users.length > 0 &&
    users.every((node) => isPropImage(node, prop.id))
  );
}

/** A text as an image in its place, with a height of its own to show. */
function drawn(
  { text: _, variant: _v, links: _l, ...node }: TextNode,
  prop: string,
): ImageNode {
  return {
    ...node,
    type: 'image',
    alt: '',
    fit: 'cover',
    bind: { ...node.bind, link: prop },
    height:
      node.height.mode === 'hug' ? { mode: 'fixed', value: 120 } : node.height,
  };
}

/** An image as a text in its place, as tall as its words. */
function written(
  { alt: _, fit: _f, links: _l, ...node }: ImageNode,
  prop: string,
): TextNode {
  const { link: _link, ...bind } = node.bind ?? {};

  return {
    ...node,
    type: 'text',
    text: '',
    variant: 'paragraph',
    links: { text: [{ prop }] },
    bind,
    height: { mode: 'hug' },
  };
}

/**
 * The design with each of these props drawn by images rather than texts, or
 * the same design when it already is.
 */
export function drawProps(
  design: PageDocument,
  props: readonly ComponentProp[],
): PageDocument {
  const changing = props.filter((prop) => canDraw(design, prop));

  if (changing.length === 0) {
    return design;
  }

  return {
    ...design,
    nodes: design.nodes.map((node) => {
      const prop = changing.find((item) => isPropText(node, item.id));

      return prop && node.type === 'text' ? drawn(node, prop.id) : node;
    }),
  };
}

/** The design with a prop written by texts, where images showed only it. */
export function writeProp(
  design: PageDocument,
  prop: ComponentProp,
): PageDocument {
  if (!canWrite(design, prop)) {
    return design;
  }

  return {
    ...design,
    nodes: design.nodes.map((node) =>
      isPropImage(node, prop.id) ? written(node, prop.id) : node,
    ),
  };
}
