import type { ChildNode } from 'domhandler';
import { parseDocument } from 'htmlparser2';

const number = String.raw`-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?`;
const length = new RegExp(`^${number}$`, 'i');
const numbers = /^[\d\s,.e+-]+$/i;
const paint = /^(?:none|currentColor|#[\da-f]{3,8})$/i;
const rule = /^(?:nonzero|evenodd)$/;

/** Every attribute an icon may have, with the values it may take. */
const attributes: Record<string, RegExp> = {
  d: /^[\d\s,.e+achlmqstvz-]+$/i,
  points: numbers,
  transform:
    /^(?:\s*(?:matrix|rotate|scale|skewX|skewY|translate)\([\d\s,.e+-]+\)\s*,?)+$/i,
  fill: paint,
  stroke: paint,
  'fill-rule': rule,
  'clip-rule': rule,
  'stroke-linecap': /^(?:butt|round|square)$/,
  'stroke-linejoin': /^(?:arcs|bevel|miter|miter-clip|round)$/,
  'stroke-dasharray': numbers,
  ...Object.fromEntries(
    [
      'cx',
      'cy',
      'r',
      'rx',
      'ry',
      'x',
      'y',
      'x1',
      'x2',
      'y1',
      'y2',
      'width',
      'height',
      'opacity',
      'fill-opacity',
      'stroke-opacity',
      'stroke-width',
      'stroke-miterlimit',
      'stroke-dashoffset',
    ].map((name) => [name, length]),
  ),
};
const elements = new Set([
  'circle',
  'ellipse',
  'g',
  'line',
  'path',
  'polygon',
  'polyline',
  'rect',
]);
/** How deep groups can be, so no icon can exhaust the stack. */
const maximumDepth = 20;

function write(nodes: ChildNode[], depth: number): string | undefined {
  let markup = '';

  for (const node of nodes) {
    if (node.type === 'text' && node.data.trim() === '') {
      continue;
    }

    if (
      node.type !== 'tag' ||
      !elements.has(node.name) ||
      depth > maximumDepth
    ) {
      return undefined;
    }

    const written = Object.entries(node.attribs).map(([name, value]) =>
      Object.hasOwn(attributes, name) && attributes[name]!.test(value)
        ? ` ${name}="${value}"`
        : undefined,
    );
    const children = write(node.children, depth + 1);

    if (written.includes(undefined) || children === undefined) {
      return undefined;
    }

    const tag = `${node.name}${written.join('')}`;
    markup += children ? `<${tag}>${children}</${node.name}>` : `<${tag}/>`;
  }

  return markup;
}

/**
 * Writes an icon's drawing again from the elements and attributes that can
 * only draw. Returns undefined when it has any other: a script, a style, a
 * link, a reference or text.
 */
export function drawingMarkup(body: string) {
  return write(parseDocument(body, { xmlMode: true }).children, 0) || undefined;
}
