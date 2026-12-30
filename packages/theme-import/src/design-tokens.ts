import { readWeight, themeCollection } from './collection';
import type { ImportedTheme } from './types';
import { readFont, readLength } from './values';

type Json = Record<string, unknown>;
type Token = { path: string[]; type: string | undefined; value: unknown };

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every token of a file by its path, with the type its groups give it. */
function flatten(file: Json) {
  const tokens = new Map<string, Token>();

  function visit(group: Json, path: string[], inherited: string | undefined) {
    const type = typeof group.$type === 'string' ? group.$type : inherited;

    // References to a group's own token say `$root`, but its name does not.
    if ('$value' in group || typeof group.$ref === 'string') {
      tokens.set(path.join('.'), {
        path: path.filter((part) => part !== '$root'),
        type,
        value: '$value' in group ? group.$value : { $ref: group.$ref },
      });
    }

    // Deep enough for any design system.
    if (path.length > 20) {
      return;
    }

    for (const [name, value] of Object.entries(group)) {
      // A group's own token is called `$root`.
      if (isObject(value) && (!name.startsWith('$') || name === '$root')) {
        visit(value, [...path, name], type);
      }
    }
  }

  visit(file, [], undefined);

  return tokens;
}

/** A dimension as CSS, from the current format or the older text one. */
function dimension(value: unknown) {
  return isObject(value) && typeof value.value === 'number'
    ? `${value.value}${String(value.unit ?? 'px')}`
    : typeof value === 'string'
      ? value
      : undefined;
}

/** A color as CSS, from the current format or the older text one. */
function color(value: unknown) {
  if (typeof value === 'string') {
    return value;
  }

  if (!isObject(value) || !Array.isArray(value.components)) {
    return isObject(value) && typeof value.hex === 'string'
      ? value.hex
      : undefined;
  }

  const channels = value.components.map((channel, index) =>
    typeof channel === 'number'
      ? // HSL and HWB give their last two channels as percentages.
        /^(?:hsl|hwb)$/.test(String(value.colorSpace)) && index > 0
        ? `${channel}%`
        : channel
      : 'none',
  );
  const alpha = typeof value.alpha === 'number' ? ` / ${value.alpha}` : '';
  const space = String(value.colorSpace);

  return /^(?:hsl|hwb|lab|lch|oklab|oklch)$/.test(space)
    ? `${space}(${channels.join(' ')}${alpha})`
    : `color(${space} ${channels.join(' ')}${alpha})`;
}

function font(value: unknown) {
  return Array.isArray(value)
    ? value.map(String).join(', ')
    : typeof value === 'string'
      ? value
      : undefined;
}

/** Whether a path has a group for one version, such as `dark.background`. */
function schemeOf(path: string[]) {
  const at = path
    .slice(0, -1)
    .findIndex((part) => /^(?:light|dark)$/i.test(part));

  return at < 0
    ? undefined
    : {
        scheme: path[at]!.toLowerCase() as 'light' | 'dark',
        name: path.filter((_, index) => index !== at).join('-'),
      };
}

/** Reads design tokens in the W3C Design Tokens format. */
export function readDesignTokens(file: Json): ImportedTheme {
  const { theme, addColor, addLength, addFont, addTextStyle } =
    themeCollection();
  const tokens = flatten(file);

  // References inside references could multiply without end.
  let steps = 0;

  /** The token or value a JSON pointer such as `#/color/red` leads to. */
  function pointed(pointer: string) {
    const parts = pointer
      .replace(/^#\/?/, '')
      .split('/')
      .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'));
    const at = parts.indexOf('$value');
    const token = tokens.get((at < 0 ? parts : parts.slice(0, at)).join('.'));
    let value = token?.value;

    for (const part of at < 0 ? [] : parts.slice(at + 1)) {
      value =
        typeof value === 'object' &&
        value !== null &&
        Object.hasOwn(value, part)
          ? (value as Json)[part]
          : undefined;
    }

    return { value, type: token?.type };
  }

  /** A value with its references to other tokens followed. */
  function follow(
    value: unknown,
    type?: string,
    depth = 0,
  ): { value: unknown; type: string | undefined } {
    steps += 1;

    if (depth > 20 || steps > 100_000) {
      return { value: undefined, type };
    }

    const reference =
      typeof value === 'string' && /^\{([^{}]+)\}$/.exec(value)?.[1];
    const target = reference
      ? tokens.get(reference)
      : isObject(value) && typeof value.$ref === 'string'
        ? pointed(value.$ref)
        : undefined;

    if (target) {
      return follow(target.value, type ?? target.type, depth + 1);
    }

    const inside = (item: unknown) => follow(item, undefined, depth + 1).value;

    return {
      type,
      value: reference
        ? undefined
        : Array.isArray(value)
          ? value.map(inside)
          : isObject(value)
            ? Object.fromEntries(
                Object.entries(value).map(([key, item]) => [key, inside(item)]),
              )
            : value,
    };
  }

  const colors = new Map<string, { light?: string; dark?: string }>();

  for (const token of tokens.values()) {
    const { value, type } = follow(token.value, token.type);
    const name = token.path.join('-');
    let added = false;

    if (type === 'color') {
      const css = color(value);
      const version = schemeOf(token.path);
      const key = version?.name ?? name;

      if (css !== undefined) {
        colors.set(key, {
          ...colors.get(key),
          [version?.scheme ?? 'light']: css,
        });
        added = true;
      }
    } else if (type === 'dimension') {
      added = addLength(name, dimension(value) ?? '');
    } else if (type === 'fontFamily') {
      const family = font(value);

      if (family) {
        addFont(name, family);
        added = true;
      }
    } else if (type === 'typography' && isObject(value)) {
      const field = (key: string) => value[key];
      const size = readLength(dimension(field('fontSize')) ?? '');
      const spacing = readLength(dimension(field('letterSpacing')) ?? '');
      const height = field('lineHeight');
      const family = font(field('fontFamily'));
      const asked = family ? readFont(family) : undefined;

      addTextStyle(name, {
        fontFamily: asked?.family,
        originalFont: asked?.original,
        fontSize: size && size >= 1 && size <= 1000 ? size : undefined,
        fontWeight: readWeight(field('fontWeight')),
        lineHeight:
          typeof height === 'number' && height >= 0.5 && height <= 5
            ? height
            : undefined,
        letterSpacing:
          spacing !== undefined && Math.abs(spacing) <= 100
            ? spacing
            : undefined,
      });
      added = true;
    }

    if (!added) {
      theme.leftOut.push(token.path.join('.'));
    }
  }

  for (const [name, { light, dark }] of colors) {
    if (addColor(name, light ?? dark!, dark ?? light)) {
      theme.hasDark ||= dark !== undefined;
    } else {
      theme.leftOut.push(name);
    }
  }

  return theme;
}
