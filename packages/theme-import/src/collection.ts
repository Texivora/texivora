import { pageFontWeight } from '@texivora/kernel';
import { readableName, slug } from './names';
import type {
  ImportedFont,
  ImportedKind,
  ImportedTextStyle,
  ImportedTheme,
} from './types';
import { readColor, readFont, readLength } from './values';

const radiusName = /radius|radii|rounded|corner/;
const spacingName = /spac(?:e|ing)|gap|padding|margin|gutter/;
const textSizeName = /^(?:text|fs|font-size)-|(?:^|-)(?:font-)?size-/;

/** Gathers the values of a file by kind, and the names of those left out. */
export function themeCollection() {
  const theme: ImportedTheme = {
    colors: [],
    spacing: [],
    radii: [],
    textStyles: [],
    fonts: [],
    hasDark: false,
    leftOut: [],
  };

  function identity(kind: ImportedKind, name: string) {
    const taken = new Set(theme[kind].map((item) => item.key));
    const base = slug(name) || 'value';
    let key = base;

    for (let suffix = 2; taken.has(key); suffix += 1) {
      key = `${base}-${suffix}`;
    }

    return { key, name: readableName(name) };
  }

  function addColor(name: string, light: string, dark = light) {
    const colors = { light: readColor(light), dark: readColor(dark) };

    if (!colors.light || !colors.dark) {
      return false;
    }

    theme.colors.push({
      ...identity('colors', name),
      light: colors.light,
      dark: colors.dark,
    });

    return true;
  }

  /** Adds a length as what its name says it is for. */
  function addLength(name: string, value: string) {
    const length = readLength(value);
    const words = slug(name);

    if (length === undefined || length < 0 || length > 10000) {
      return false;
    }

    if (radiusName.test(words)) {
      theme.radii.push({ ...identity('radii', name), value: length });
    } else if (textSizeName.test(words) && length >= 1 && length <= 1000) {
      theme.textStyles.push({
        ...identity('textStyles', name.replace(/^(?:text|fs)-/i, '')),
        fontSize: length,
      });
    } else if (spacingName.test(words)) {
      theme.spacing.push({ ...identity('spacing', name), value: length });
    } else {
      return false;
    }

    return true;
  }

  function addFont(name: string, value: string) {
    const font: Pick<ImportedFont, 'family' | 'original'> = readFont(value);

    theme.fonts.push({ ...identity('fonts', name), ...font });
  }

  function addTextStyle(
    name: string,
    style: Omit<ImportedTextStyle, 'key' | 'name' | 'id' | 'role'>,
  ) {
    theme.textStyles.push({ ...identity('textStyles', name), ...style });
  }

  return { theme, addColor, addLength, addFont, addTextStyle };
}

/** A font weight as one of those a theme offers. */
export function readWeight(value: unknown) {
  const words: Record<string, string> = { normal: '400', bold: '700' };
  const parsed = pageFontWeight.safeParse(
    words[String(value).toLowerCase()] ?? String(value),
  );

  return parsed.data;
}
