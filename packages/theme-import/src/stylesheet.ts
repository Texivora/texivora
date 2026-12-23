import type { Atrule, CssNode, Rule } from 'css-tree';
import { generate, parse, walk } from './css-tree';

/** The window a website is read in, in pixels. */
export const readingWindow = { width: 1280, height: 800 };

export type StyleRule = {
  selector: string;
  /** What decides between two rules for one element: the higher wins. */
  weight: number;
  /** Whether it applies only to visitors who prefer dark colors. */
  dark: boolean;
  declarations: { property: string; value: string; important: boolean }[];
};

/** Enough for large sites; the rest of a longer stylesheet is not read. */
const maximumRules = 20_000;
const read =
  /^(?:--.+|color|background(?:-color)?|border(?:-(?:top|bottom))?(?:-color)?|border-radius|font(?:-(?:size|family|weight))?|line-height|letter-spacing)$/;

/** Whether a media query holds in the reading window, and for whom. */
function media(query: string): 'all' | 'dark' | undefined {
  let result: 'all' | 'dark' | undefined;

  for (const option of query.toLowerCase().split(',')) {
    let dark = false;
    const holds = option.split(/\band\b/).every((part) => {
      const feature = part.trim().replace(/^only\s+/, '');
      const scheme = /^\(prefers-color-scheme:\s*(light|dark)\)$/.exec(
        feature,
      )?.[1];

      if (scheme) {
        dark = scheme === 'dark';

        return dark;
      }

      const width =
        /^\((min|max)-width:\s*([\d.]+)(px|r?em)\)$/.exec(feature) ??
        /^\(width\s*([<>])=?\s*([\d.]+)(px|r?em)\)$/.exec(feature);

      if (width) {
        const pixels = Number(width[2]) * (width[3] === 'px' ? 1 : 16);

        return /min|>/.test(width[1]!)
          ? readingWindow.width >= pixels
          : readingWindow.width <= pixels;
      }

      return /^(?:all|screen|\(hover:\s*hover\)|\(hover\))$/.test(feature);
    });

    if (holds && !dark) {
      return 'all';
    }

    result ??= holds ? 'dark' : undefined;
  }

  return result;
}

/** How specific a selector is, as one number. */
function specificity(selector: CssNode) {
  let weight = 0;

  walk(selector, {
    enter(node: CssNode) {
      if (node.type === 'IdSelector') {
        weight += 1_000_000;
      } else if (
        node.type === 'ClassSelector' ||
        node.type === 'AttributeSelector'
      ) {
        weight += 1000;
      } else if (node.type === 'TypeSelector' && node.name !== '*') {
        weight += 1;
      } else if (node.type === 'PseudoClassSelector') {
        if (node.name === 'where') {
          return walk.skip;
        }

        weight += /^(?:is|not|has)$/.test(node.name) ? 0 : 1000;
      }

      return undefined;
    },
  });

  return weight;
}

/** The rules of a stylesheet that apply in the reading window, in order. */
export function readRules(css: string) {
  const rules: StyleRule[] = [];
  const parents: (Atrule | Rule)[] = [];
  let latest: { parents: string; rules: StyleRule[] } | undefined;
  const ids = new WeakMap<object, number>();
  let next = 0;

  /** The selectors of the rule being read, inside those it is nested in. */
  function selectors() {
    let outer: { text: string; weight: number }[] | undefined;

    for (const parent of parents) {
      if (parent.type !== 'Rule' || parent.prelude.type !== 'SelectorList') {
        continue;
      }

      const own = parent.prelude.children.toArray().map((node) => ({
        text: generate(node),
        weight: specificity(node),
      }));

      if (outer) {
        const around = outer.map(({ text }) => text).join(',');
        const weight = Math.max(...outer.map((item) => item.weight));
        outer = own.map((item) => ({
          text: item.text.includes('&')
            ? item.text.replaceAll('&', `:is(${around})`)
            : `:is(${around}) ${item.text}`,
          weight: item.weight + weight,
        }));
      } else {
        outer = own;
      }
    }

    return outer ?? [];
  }

  /** The rules the declarations being read belong to. */
  function current() {
    const key = parents.map((parent) => ids.get(parent)).join(' ');

    if (latest?.parents === key) {
      return latest.rules;
    }

    latest = { parents: key, rules: [] };
    let dark = false;

    for (const parent of parents) {
      if (parent.type === 'Atrule') {
        const name = parent.name.toLowerCase();
        const applies =
          name === 'media'
            ? media(parent.prelude ? generate(parent.prelude) : '')
            : name === 'layer' || name === 'supports'
              ? 'all'
              : undefined;

        if (!applies) {
          return latest.rules;
        }

        dark ||= applies === 'dark';
      }
    }

    latest.rules = selectors().map(({ text, weight }) => ({
      selector: text,
      weight,
      dark,
      declarations: [],
    }));
    rules.push(...latest.rules);

    return latest.rules;
  }

  walk(parse(css, { parseCustomProperty: false }), {
    enter(node: CssNode) {
      if (node.type === 'Atrule' || node.type === 'Rule') {
        ids.set(node, (next += 1));
        parents.push(node);
      } else if (
        node.type === 'Declaration' &&
        read.test(node.property) &&
        rules.length < maximumRules
      ) {
        for (const rule of current()) {
          rule.declarations.push({
            property: node.property,
            value: generate(node.value).trim(),
            important: Boolean(node.important),
          });
        }
      }
    },
    leave(node: CssNode) {
      if (node.type === 'Atrule' || node.type === 'Rule') {
        parents.pop();
      }
    },
  });

  return rules;
}

/** The addresses a stylesheet imports, as they are written. */
export function readImports(css: string) {
  const imports: string[] = [];

  walk(parse(css, { parseRulePrelude: false, parseValue: false }), {
    visit: 'Atrule',
    enter(node: Atrule) {
      const [address] =
        node.name.toLowerCase() === 'import' &&
        node.prelude?.type === 'AtrulePrelude'
          ? node.prelude.children.toArray()
          : [];

      if (address?.type === 'String' || address?.type === 'Url') {
        imports.push(address.value);
      }
    },
  });

  return imports;
}
