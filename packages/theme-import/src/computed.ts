import { compile } from 'css-select';
import { type AnyNode, type Element, isTag } from 'domhandler';
import * as domutils from 'domutils';
import { readWeight } from './collection';
import { resolver, type Variables } from './css';
import {
  readingWindow,
  readRules,
  type Scheme,
  type StyleRule,
} from './stylesheet';
import { readColor, readLength, readNumber } from './values';

/** How an element is drawn, as far as a theme can hold it. */
export type Computed = {
  variables: Variables;
  /** Left out until a site sets one. */
  color?: string | undefined;
  /** Its own background, unless it is see-through. */
  background?: string | undefined;
  border?: string | undefined;
  radius?: number | undefined;
  fontFamily?: string | undefined;
  fontSize: number;
  fontWeight: string;
  lineHeight?: number | undefined;
  letterSpacing: number;
};

type Query = (element: AnyNode) => boolean;

/** What browsers draw before a site's own styles. */
const browserStyles = `
  h1 { font-size: 2em; font-weight: bold }
  h2 { font-size: 1.5em; font-weight: bold }
  h3 { font-size: 1.17em; font-weight: bold }
  small { font-size: 0.8333em }
  button, input { font: 400 13.33px Arial }
`;
const keywords: Record<string, number> = {
  small: 13,
  medium: 16,
  large: 18,
  'x-large': 24,
  'xx-large': 32,
};
/** Elements nested deeper than this are not read. */
const maximumDepth = 100;
/** How many other elements all selectors together may look at. */
const maximumSteps = 10_000_000;
/** What each cascade layer adds: more than any selector weighs. */
const layerWeight = 1e10;
const never = () => false;
// How a page looks at rest: nothing is pointed at, pressed or visited.
const states = Object.fromEntries(
  [
    'hover',
    'focus',
    'focus-visible',
    'focus-within',
    'active',
    'visited',
    'target',
    'before',
    'after',
    'disabled',
    'checked',
    'placeholder-shown',
    'autofill',
    'invalid',
  ].map((name) => [name, never]),
);

/** The parts of a value, split at spaces outside parentheses. */
function words(value: string) {
  return (
    value.match(/(?:[^\s(]*\([^()]*(?:\([^()]*\)[^()]*)*\)|[^\s(])+/g) ?? []
  );
}

/** The color in a shorthand such as `border` or `background`. */
function colorIn(value: string) {
  return (
    readColor(value) ??
    words(value)
      .map(readColor)
      .find((color) => color !== undefined)
  );
}

function opaque(color: string | undefined) {
  return color !== undefined && color !== 'transparent' && color.length === 7
    ? color
    : undefined;
}

/**
 * Works out how elements of a page are drawn from its stylesheets, as a
 * browser would for the few properties a theme has.
 */
export function pageStyles(css: string) {
  const rules = readRules(css);
  // Whatever a site sets, in any layer, beats what browsers do.
  const defaults = readRules(browserStyles).map((rule) => ({
    ...rule,
    layer: 0,
  }));
  const layers = rules.reduce((most, { layer }) => Math.max(most, layer), 1);
  let styled = false;
  const queries = new Map<string, Query | undefined>();
  let steps = 0;

  /** Selectors can be written to take forever. */
  function spend(amount: number) {
    steps += amount;

    if (steps > maximumSteps) {
      throw new Error('The page takes too long to read.');
    }
  }

  const adapter = {
    ...domutils,
    isTag,
    getParent(node: Element) {
      spend(1);

      return domutils.getParent(node);
    },
    getChildren(node: AnyNode) {
      const children = domutils.getChildren(node);
      spend(children.length);

      return children;
    },
    getSiblings(node: AnyNode) {
      const siblings = domutils.getSiblings(node);
      spend(siblings.length);

      return siblings;
    },
  };

  function query(selector: string) {
    if (!queries.has(selector)) {
      let compiled: Query | undefined;

      try {
        compiled =
          selector.length > 500 || selector.includes('::')
            ? undefined
            : compile<AnyNode, Element>(
                selector.replaceAll(':where(', ':is('),
                { adapter, pseudos: states, cacheResults: false },
              );
      } catch {
        // Selectors this reader does not know match nothing.
      }

      queries.set(selector, compiled);
    }

    return queries.get(selector);
  }

  /** How elements are drawn in one version of the page. */
  function reader(scheme: Scheme) {
    const known = new Map<Element, Computed>();

    /** The declarations that win on one element. */
    function declared(element: Element) {
      const own = new Map<string, { value: string; weight: number }>();

      const add = ({ declarations, layer, weight }: StyleRule) => {
        for (const { property, value, important } of declarations) {
          // Important declarations win in the opposite order of layers, except
          // those on the element itself, which win over every layer.
          const place =
            important && layer <= layers ? 2 * layers + 2 - layer : layer;
          const total =
            (important ? 4e15 : 0) +
            place * layerWeight +
            Math.min(weight, 1e9);

          if (total >= (own.get(property)?.weight ?? 0)) {
            // Set again, so later declarations stay last.
            own.delete(property);
            own.set(property, { value, weight: total });
          }
        }
      };

      for (const rule of [...defaults, ...rules]) {
        if (
          (!rule.scheme || rule.scheme === scheme) &&
          query(rule.selector)?.(element)
        ) {
          add(rule);
        }
      }

      const inline = element.attribs.style;

      if (inline) {
        for (const rule of readRules(`x{${inline.slice(0, 5000)}}`)) {
          add({ ...rule, layer: 3 * layers + 3 });
        }
      }

      // The most telling last, whatever order properties were met in.
      return [...own].sort(([, a], [, b]) => a.weight - b.weight);
    }

    function compute(element: Element, depth = 0): Computed {
      const saved = known.get(element);

      if (saved) {
        return saved;
      }

      const parent = element.parent;
      const inherited: Computed =
        parent?.type === 'tag' && depth < maximumDepth
          ? compute(parent as Element, depth + 1)
          : {
              variables: new Map(),
              fontSize: 16,
              fontWeight: '400',
              letterSpacing: 0,
            };
      const own = declared(element);
      const custom = own.filter(([property]) => property.startsWith('--'));
      const variables =
        custom.length > 0
          ? new Map([
              ...inherited.variables,
              ...custom.map(([name, { value }]) => [name, value] as const),
            ])
          : inherited.variables;
      const resolve = resolver(variables, scheme);
      const style: Computed = {
        ...inherited,
        variables,
        background: undefined,
        border: undefined,
        radius: undefined,
      };
      const root = parent?.type === 'tag' ? rootSize : 16;
      const length = (value: string, em: number) =>
        readLength(
          value.replace(
            /(-?\d*\.?\d+)(rem|em|vw|vh|%)/g,
            (_, amount: string, unit: string) =>
              `${
                Number(amount) *
                (unit === 'rem'
                  ? root
                  : unit === 'em'
                    ? em
                    : unit === '%'
                      ? em / 100
                      : unit === 'vw'
                        ? readingWindow.width / 100
                        : readingWindow.height / 100)
              }px`,
          ),
        );

      function setSize(value: string) {
        const size =
          keywords[value.toLowerCase()] ?? length(value, inherited.fontSize);

        if (size !== undefined && size >= 1 && size <= 1000) {
          style.fontSize = size;
        }
      }

      function setWeight(value: string) {
        const number = Number(value);
        // Variable fonts have weights in between.
        style.fontWeight =
          readWeight(
            Number.isFinite(number)
              ? Math.min(900, Math.max(300, Math.round(number / 100) * 100))
              : value,
          ) ?? style.fontWeight;
      }

      function setLineHeight(value: string) {
        const height =
          readNumber(value) ??
          (length(value, style.fontSize) ?? Number.NaN) / style.fontSize;
        style.lineHeight =
          height >= 0.5 && height <= 5
            ? Math.round(height * 100) / 100
            : undefined;
      }

      // Other lengths depend on the font's size, so it comes first.
      const order = (property: string) =>
        property === 'font' || property === 'font-size' ? 0 : 1;

      for (const [property, declaration] of [...own].sort(
        ([a], [b]) => order(a) - order(b),
      )) {
        const value = property.startsWith('--')
          ? undefined
          : resolve(declaration.value);

        if (!value || /^(?:inherit|unset|currentcolor)$/i.test(value)) {
          continue;
        }

        // Only the browser's own styles are in the lowest place.
        styled ||= declaration.weight >= layerWeight;

        if (property === 'color') {
          style.color = readColor(value) ?? style.color;
        } else if (property.startsWith('background')) {
          style.background = opaque(colorIn(value));
        } else if (property === 'border-radius') {
          const radius = length(words(value)[0] ?? '', style.fontSize);
          // A pill's radius can be as good as endless.
          style.radius = /infinity|e\+?\d/.test(value)
            ? 9999
            : radius === undefined || value.includes('%')
              ? undefined
              : Math.min(9999, radius);
        } else if (property.startsWith('border')) {
          const color = colorIn(value);

          if (/^(?:0|none)\b/.test(value)) {
            style.border = undefined;
          } else if (color && !/^transparent$|^#.{6}00$/.test(color)) {
            style.border = color;
          }
        } else if (property === 'font') {
          const parts =
            /^(?:(?:normal|italic|small-caps)\s+)*(?:([\w]+)\s+)?([\d.]+(?:px|r?em|%)|calc\(.+?\))(?:\s*\/\s*(\S+))?\s+(.+)$/i.exec(
              value,
            );

          if (parts) {
            setWeight(parts[1] ?? '400');
            setSize(parts[2]!);
            setLineHeight(parts[3] ?? 'normal');
            style.fontFamily = parts[4];
          }
        } else if (property === 'font-size') {
          setSize(value);
        } else if (property === 'font-family') {
          style.fontFamily = value;
        } else if (property === 'font-weight') {
          setWeight(value);
        } else if (property === 'line-height') {
          setLineHeight(value);
        } else if (property === 'letter-spacing') {
          const spacing = length(value, style.fontSize);
          style.letterSpacing =
            spacing !== undefined && Math.abs(spacing) <= 100 ? spacing : 0;
        }
      }

      if (parent?.type !== 'tag') {
        rootSize = style.fontSize;
      }

      known.set(element, style);

      return style;
    }

    // The size `rem` stands for, known once the page's root is read.
    let rootSize = 16;

    return (element: Element) => compute(element);
  }

  return {
    reader,
    /** Whether the site itself styled any element read so far. */
    isStyled: () => styled,
    /** Whether anything in the stylesheets is for a dark version. */
    mentionsDark:
      rules.some((rule) => rule.scheme || /dark/i.test(rule.selector)) ||
      /light-dark\(/i.test(css),
  };
}
