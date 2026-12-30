import { fontName, type ProjectTheme } from '@texivora/kernel';
import type { ImportedFont } from '@texivora/theme-import';

type Value =
  | Pick<ProjectTheme['colors'][number], 'light' | 'dark'>
  | { value: number }
  | Pick<ImportedFont, 'family' | 'original'>
  | ({
      [Field in
        | 'fontFamily'
        | 'fontSize'
        | 'fontWeight'
        | 'originalFont']?: unknown;
    } & { isFontMissing?: boolean | undefined });

/** The font of a text style, and what it asked for if that is another one. */
function fontOf(family: unknown, original: unknown) {
  if (typeof family !== 'string') {
    return undefined;
  }

  const name = fontName(family);

  return typeof original === 'string' &&
    original.toLowerCase() !== name.toLowerCase()
    ? `${original} as ${name}`
    : name;
}

/** A token's value at a glance: its colors, its size or its font. */
export function ImportValue({
  value,
  dark = true,
}: {
  value: Value;
  /** Whether to show a color's dark version beside its light one. */
  dark?: boolean;
}) {
  if ('light' in value) {
    return (
      <span className='inline-flex shrink-0 overflow-hidden rounded border'>
        <span className='size-4' style={{ background: value.light }} />
        {dark && <span className='size-4' style={{ background: value.dark }} />}
      </span>
    );
  }

  if ('value' in value) {
    return <span className='text-muted-foreground'>{value.value}px</span>;
  }

  if ('family' in value) {
    const name = fontName(value.family);

    // The file's own font is not copied, so say what is used instead.
    return value.original.toLowerCase() === name.toLowerCase() ? null : (
      <span className='text-muted-foreground'>as {name}</span>
    );
  }

  return (
    <span className='text-muted-foreground'>
      {[
        fontOf(value.fontFamily, value.originalFont),
        value.isFontMissing && '(not in this project)',
        value.fontSize && `${value.fontSize}px`,
        value.fontWeight,
      ]
        .filter(Boolean)
        .join(' ')}
    </span>
  );
}
