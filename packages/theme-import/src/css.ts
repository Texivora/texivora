import type { Atrule, CssNode, Rule } from 'css-tree';
import { readTextDetails, themeCollection } from './collection';
import { generate, parse, walk } from './css-tree';
import { slug } from './names';
import type { ImportedTheme } from './types';

type Scope = 'base' | 'light' | 'dark';
export type Variables = Map<string, string>;

/** At-rules that keep applying what is inside them. */
const passing = new Set(['layer', 'supports', 'theme']);
const page = String.raw`(?::root|:host|html|body)`;
const mark = (scheme: string) =>
  String.raw`(?:\.${scheme}|\.theme-${scheme}|\[[\w-]*(?:theme|mode|scheme)[\w-]*[~|^$*]?="?${scheme}"?(?:\s+i)?\])`;
const selectors: [Scope, RegExp][] = [
  ['base', new RegExp(`^${page}$`)],
  ['light', new RegExp(`^${page}?${mark('light')}$`)],
  ['dark', new RegExp(`^${page}?${mark('dark')}$`)],
  // A page that follows the device unless told to be light.
  ['base', new RegExp(`^${page}:not\\(${mark('light')}\\)$`)],
];

/** Which version of the theme an at-rule's contents are for. */
function atRuleScope(rule: Atrule): Scope | undefined {
  const name = rule.name.toLowerCase();

  if (name === 'media') {
    const query = rule.prelude ? generate(rule.prelude) : '';
    const scheme = /^\(prefers-color-scheme:\s*(light|dark)\)$/.exec(query);

    return scheme?.[1] as Scope | undefined;
  }

  return passing.has(name) ? 'base' : undefined;
}

/** Which version of the theme a selector sets, or undefined for elements. */
function selectorScope(selector: string) {
  return selectors.find(([, pattern]) => pattern.test(selector))?.[0];
}

/** The custom properties a stylesheet sets on the page, by version. */
function readVariables(css: string) {
  const found: Record<Scope, Variables> = {
    base: new Map(),
    light: new Map(),
    dark: new Map(),
  };
  const parents: (Atrule | Rule)[] = [];

  function scopes(): Scope[] {
    let current: Scope[] = ['base'];

    const narrow = (next: Scope[]) => {
      // A version applies to everything inside it.
      current = current.flatMap((outer) =>
        next.map((inner) => (inner === 'base' ? outer : inner)),
      );
    };

    for (const parent of parents) {
      if (parent.type === 'Atrule') {
        const scope = atRuleScope(parent);
        narrow(scope ? [scope] : []);
      } else {
        narrow(
          parent.prelude.type === 'SelectorList'
            ? parent.prelude.children.toArray().flatMap((selector) => {
                // Nested rules may say `&.dark`.
                const text = generate(selector).replace(/^&/, '');

                return selectorScope(text) ?? [];
              })
            : [],
        );
      }
    }

    // Tailwind's `@theme` sets variables without a selector; others need one.
    return parents.some(
      (parent) =>
        parent.type === 'Rule' || parent.name.toLowerCase() === 'theme',
    )
      ? [...new Set(current)]
      : [];
  }

  walk(parse(css, { parseCustomProperty: false }), {
    enter(node: CssNode) {
      if (node.type === 'Atrule' || node.type === 'Rule') {
        parents.push(node);
      } else if (
        node.type === 'Declaration' &&
        node.property.startsWith('--')
      ) {
        for (const scope of scopes()) {
          found[scope].set(node.property, generate(node.value).trim());
        }
      }
    },
    leave(node: CssNode) {
      if (node.type === 'Atrule' || node.type === 'Rule') {
        parents.pop();
      }
    },
  });

  return found;
}

/** The text between a function's parentheses, split at its own commas. */
function splitArguments(text: string) {
  const parts = [''];
  let depth = 0;

  for (const character of text) {
    if (character === ',' && depth === 0) {
      parts.push('');
    } else {
      depth += character === '(' ? 1 : character === ')' ? -1 : 0;
      parts[parts.length - 1] += character;
    }
  }

  return parts.map((part) => part.trim());
}

/** Where the parenthesis opened just before `start` closes. */
function closing(text: string, start: number) {
  let depth = 1;

  for (let index = start; index < text.length; index += 1) {
    depth += text[index] === '(' ? 1 : text[index] === ')' ? -1 : 0;

    if (depth === 0) {
      return index;
    }
  }

  return -1;
}

/**
 * Fills in the variables of values, for one version of the theme. A variable
 * that is missing or refers to itself gives undefined.
 */
export function resolver(variables: Variables, scheme: 'light' | 'dark') {
  // Each variable is worked out once, however often a file refers to it.
  const known = new Map<string, string | undefined>();

  function variable(name: string, depth: number) {
    if (!known.has(name)) {
      const value = variables.get(name);
      // Until it is worked out, a variable that refers to itself is missing.
      known.set(name, undefined);
      known.set(
        name,
        value === undefined ? undefined : resolve(value, depth + 1),
      );
    }

    return known.get(name);
  }

  function resolve(value: string, depth = 0): string | undefined {
    // Enough for any theme, and a stop for values built to grow forever.
    if (depth > 30 || value.length > 1000) {
      return undefined;
    }

    const match = /(?<![\w-])(var|light-dark)\(/i.exec(value);

    if (!match) {
      return value.trim();
    }

    const start = match.index + match[0].length;
    const end = closing(value, start);

    if (end < 0) {
      return undefined;
    }

    const inside = value.slice(start, end);
    let filled: string | undefined;

    if (match[1]!.toLowerCase() === 'var') {
      const comma = inside.indexOf(',');
      const name = (comma < 0 ? inside : inside.slice(0, comma)).trim();
      filled =
        variable(name, depth) ??
        (comma < 0 ? undefined : inside.slice(comma + 1));
    } else {
      filled = splitArguments(inside)[scheme === 'light' ? 0 : 1];
    }

    return filled === undefined
      ? undefined
      : resolve(
          `${value.slice(0, match.index)}${filled}${value.slice(end + 1)}`,
          depth + 1,
        );
  }

  return (value: string) => resolve(value);
}

/** Whether a variable only passes on another of the same name. */
function repeats(name: string, value: string, variables: Variables) {
  const other = /^var\(\s*(--[\w-]+)\s*\)$/.exec(value)?.[1];
  const bare = (text: string) =>
    text.replace(/^--(?:color-|radius-|font-)?/, '');

  return (
    other !== undefined &&
    other !== name &&
    variables.has(other) &&
    bare(other) === bare(name)
  );
}

/**
 * Reads the custom properties a stylesheet sets on the whole page, with those
 * of its dark version. The stylesheet is only ever read as text.
 */
export function readCss(
  css: string,
  collection = themeCollection(),
): ImportedTheme {
  const { theme, addColor, addLength, addFont } = collection;
  const found = readVariables(css);
  const light = new Map([...found.base, ...found.light]);
  const dark = new Map([...found.base, ...found.dark]);
  const inLight = resolver(light, 'light');
  const inDark = resolver(dark, 'dark');

  for (const name of new Set([...light.keys(), ...dark.keys()])) {
    const value = light.get(name) ?? dark.get(name)!;
    const words = slug(name);

    // Tailwind clears its own values this way.
    if (
      value === 'initial' ||
      // Tailwind's own workings.
      name.startsWith('--tw-') ||
      name.includes('*') ||
      repeats(name, value, light)
    ) {
      continue;
    }

    // A size's own details come with the size.
    const detail = /^--(.+)--(line-height|letter-spacing|font-weight)$/.exec(
      name,
    );

    if (detail) {
      continue;
    }

    const shown = inLight(value);
    const night = inDark(dark.get(name) ?? value);

    // Tailwind's `--spacing` is a unit its classes multiply, not a space.
    if (shown === undefined || name === '--spacing') {
      theme.leftOut.push(name.slice(2));
    } else if (addColor(name.slice(2), shown, night)) {
      theme.hasDark ||= shown !== night;
    } else if (addLength(name.slice(2), shown)) {
      const style = theme.textStyles.at(-1);

      if (style?.fontSize && light.has(name) && name.startsWith('--text-')) {
        const own = (field: string) =>
          inLight(light.get(`${name}--${field}`) ?? '') ?? '';

        Object.assign(
          style,
          readTextDetails(style.fontSize, {
            lineHeight: own('line-height'),
            letterSpacing: own('letter-spacing'),
            fontWeight: own('font-weight'),
          }),
        );
      }
    } else if (
      /^font(?:-family)?(?:-|$)/.test(words) &&
      /[a-z]/i.test(shown) &&
      !/\d(?:px|r?em)|weight|size|height|spacing|feature/.test(
        `${shown} ${words}`,
      )
    ) {
      addFont(name.slice(2), shown);
    } else {
      theme.leftOut.push(name.slice(2));
    }
  }

  return theme;
}
