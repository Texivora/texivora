import type { Atrule, CssNode, Rule } from 'css-tree';
import { generate, parse, walk } from './css-tree';

export type Scheme = 'light' | 'dark';

/** The window a website is read in, in pixels. */
export const readingWindow = { width: 1280, height: 800 };

export type StyleRule = {
  selector: string;
  /** Between two rules of one layer, the higher wins. */
  weight: number;
  /** The place of its cascade layer; styles outside layers come last. */
  layer: number;
  /** The only version of the page it applies to, if it does not to both. */
  scheme?: Scheme | undefined;
  declarations: { property: string; value: string; important: boolean }[];
};

/** Enough for large sites; the rest of a longer stylesheet is not read. */
const maximumRules = 20_000;
const read =
  /^(?:--.+|color|background(?:-color)?|border(?:-(?:top|bottom))?(?:-color)?|border-radius|font(?:-(?:size|family|weight))?|line-height|letter-spacing)$/;

/** Whether a media query holds in the reading window, and for whom. */
export function mediaScheme(query: string): Scheme | 'all' | undefined {
  let result: Scheme | undefined;

  for (const option of query.toLowerCase().split(',')) {
    const schemes = new Set<Scheme>();
    const holds = option.split(/\band\b/).every((part) => {
      const feature = part.trim().replace(/^only\s+/, '');
      const wanted = /^\(prefers-color-scheme:\s*(light|dark)\)$/.exec(
        feature,
      )?.[1];

      if (wanted) {
        schemes.add(wanted as Scheme);

        return schemes.size === 1;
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

    if (!holds) {
      continue;
    }

    const [scheme] = schemes;

    // One option for each version is as good as no condition.
    if (!scheme || (result && result !== scheme)) {
      return 'all';
    }

    result = scheme;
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

/** The cascade layers of a stylesheet, in the order they are first named. */
function createLayers() {
  type Layer = { inner: Map<string, Layer>; place: number };
  const root: Layer = { inner: new Map(), place: 0 };

  /** The layer at a path such as `base.type`, inside another one. */
  function find(path: string, outer = root) {
    let layer = outer;

    for (const name of path.split('.')) {
      const next = layer.inner.get(name) ?? { inner: new Map(), place: 0 };
      layer.inner.set(name, next);
      layer = next;
    }

    return layer;
  }

  /** Numbers the layers. Styles of a layer beat those of layers inside it. */
  function order() {
    let place = 0;

    const visit = (layer: Layer) => {
      layer.inner.forEach(visit);
      layer.place = place += 1;
    };

    visit(root);
  }

  return { root, find, order };
}

/** The rules of a stylesheet that apply in the reading window, in order. */
export function readRules(css: string) {
  const rules: StyleRule[] = [];
  const parents: (Atrule | Rule)[] = [];
  const layers = createLayers();
  const layerOf = new Map<StyleRule | Atrule, typeof layers.root>();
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

  /** The cascade layer that is being read. */
  function currentLayer() {
    return (
      parents
        .map((parent) =>
          parent.type === 'Atrule' ? layerOf.get(parent) : undefined,
        )
        .findLast((layer) => layer !== undefined) ?? layers.root
    );
  }

  /** Notes the layers an at-rule names, with or without styles in it. */
  function readLayer(node: Atrule) {
    const outer = currentLayer();
    const names = node.prelude ? generate(node.prelude).split(',') : [];
    // Without a name, a layer is one of its own.
    const [first] = (names.length > 0 ? names : [`#${next}`]).map((name) =>
      layers.find(name.trim(), outer),
    );

    if (node.block && first) {
      layerOf.set(node, first);
    }
  }

  /** The rules the declarations being read belong to. */
  function current() {
    const key = parents.map((parent) => ids.get(parent)).join(' ');

    if (latest?.parents === key) {
      return latest.rules;
    }

    latest = { parents: key, rules: [] };
    let scheme: Scheme | undefined;

    for (const parent of parents) {
      if (parent.type === 'Atrule') {
        const name = parent.name.toLowerCase();
        const applies =
          name === 'media'
            ? mediaScheme(parent.prelude ? generate(parent.prelude) : '')
            : name === 'layer' || name === 'supports'
              ? 'all'
              : undefined;

        if (!applies || (applies !== 'all' && scheme && scheme !== applies)) {
          return latest.rules;
        }

        scheme = applies === 'all' ? scheme : applies;
      }
    }

    latest.rules = selectors().map(({ text, weight }) => ({
      selector: text,
      weight,
      layer: 0,
      scheme,
      declarations: [],
    }));
    rules.push(...latest.rules);
    const layer = currentLayer();
    latest.rules.forEach((rule) => layerOf.set(rule, layer));

    return latest.rules;
  }

  walk(parse(css, { parseCustomProperty: false }), {
    enter(node: CssNode) {
      if (node.type === 'Atrule' || node.type === 'Rule') {
        ids.set(node, (next += 1));

        if (node.type === 'Atrule' && node.name.toLowerCase() === 'layer') {
          readLayer(node);
        }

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

  layers.order();

  for (const rule of rules) {
    rule.layer = layerOf.get(rule)?.place ?? 0;
  }

  return rules;
}

/**
 * Puts styles inside at-rules such as `@media (…)`, without loose braces that
 * would end them early.
 */
export function wrapStyles(css: string, around: readonly string[]) {
  return around.reduceRight(
    (inside, rule) => `${rule}{${inside}}`,
    around.length > 0 ? generate(parse(css)) : css,
  );
}

/** The at-rules that stand for a stylesheet's media, or none if unused. */
export function readMedia(query: string) {
  const scheme = query.trim() === '' ? 'all' : mediaScheme(query);

  if (!scheme) {
    return undefined;
  }

  return scheme === 'all' ? [] : [`@media (prefers-color-scheme:${scheme})`];
}

/**
 * What a stylesheet starts with, in order: the addresses it imports, as they
 * are written, with the at-rules each stands in, and the layers it names
 * before them.
 */
export function readImports(css: string) {
  const imports: ({ href: string; around: string[] } | { css: string })[] = [];

  const sheet = parse(css, { parseRulePrelude: false, parseValue: false });

  if (sheet.type !== 'StyleSheet') {
    return imports;
  }

  for (const node of sheet.children.toArray()) {
    if (node.type !== 'Atrule' || node.prelude?.type !== 'AtrulePrelude') {
      continue;
    }

    const name = node.name.toLowerCase();

    if (name === 'layer' && !node.block) {
      imports.push({ css: generate(node) });
    } else if (name === 'import') {
      const [address, ...conditions] = node.prelude.children.toArray();
      const around: string[] = [];
      let applies = true;

      for (const condition of conditions) {
        const text = generate(condition);
        const layer = /^layer(?:\((.*)\))?$/i.exec(text);

        if (layer) {
          around.push(`@layer ${layer[1] ?? ''}`);
        } else if (condition.type === 'MediaQueryList') {
          const media = readMedia(text);
          applies = media !== undefined;
          around.push(...(media ?? []));
        }
      }

      if (applies && (address?.type === 'String' || address?.type === 'Url')) {
        imports.push({ href: address.value, around });
      }
    }
  }

  return imports;
}
