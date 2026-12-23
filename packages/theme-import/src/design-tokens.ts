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

    if ('$value' in group) {
      tokens.set(path.join('.'), { path, type, value: group.$value });
    }

    // Deep enough for any design system.
    if (path.length > 20) {
      return;
    }

    for (const [name, value] of Object.entries(group)) {
      // A group's own token is called `$root`.
      if (isObject(value) && (!name.startsWith('$') || name === '$root')) {
        visit(value, name === '$root' ? path : [...path, name], type);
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

  /** A value with its references to other tokens followed. */
  function follow(
    value: unknown,
    type?: string,
    depth = 0,
  ): { value: unknown; type: string | undefined } {
    const reference =
      typeof value === 'string' && /^\{([^{}]+)\}$/.exec(value)?.[1];

    if (!reference) {
      return { value, type };
    }

    const target = tokens.get(reference);

    return target && depth < 20
      ? follow(target.value, type ?? target.type, depth + 1)
      : { value: undefined, type };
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
      const field = (key: string) => follow(value[key]).value;
      const size = readLength(dimension(field('fontSize')) ?? '');
      const spacing = readLength(dimension(field('letterSpacing')) ?? '');
      const height = field('lineHeight');
      const family = font(field('fontFamily'));

      addTextStyle(name, {
        fontFamily: family ? readFont(family).family : undefined,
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
