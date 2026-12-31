import { z } from 'zod';

/** What of a JSON Schema says how to show a value. */
const described = z.looseObject({
  title: z.string().optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
  items: z.unknown().optional(),
});

/** The longest text of a value that is shown, unless all of it has to be. */
const maximumText = 300;

/** `isListed` as `Is listed`, for what has no title. */
export function wordsOf(key: string) {
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();

  return words.charAt(0).toUpperCase() + words.slice(1);
}

function textOf(
  value: unknown,
  names: ReadonlyMap<string, string>,
  maximum: number,
) {
  if (value === null || value === undefined || value === '') {
    return 'None';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  const text = names.get(String(value)) ?? String(value);

  return text.length > maximum ? `${text.slice(0, maximum)}…` : text;
}

/**
 * Every value in the input of a plugin's action, with what it is called. The
 * names are of what an ID stands for, such as an image.
 */
export function shownInput(
  input: unknown,
  schema: unknown,
  names: ReadonlyMap<string, string>,
  label = 'Value',
  maximum = maximumText,
): { label: string; value: string }[] {
  const {
    title = label,
    properties,
    items,
  } = described.safeParse(schema).data ?? {};

  if (Array.isArray(input)) {
    return input.length === 0
      ? [{ label: title, value: 'None' }]
      : input.flatMap((item) => shownInput(item, items, names, title, maximum));
  }

  if (typeof input === 'object' && input !== null) {
    return Object.entries(input).flatMap(([key, value]) =>
      shownInput(value, properties?.[key], names, wordsOf(key), maximum),
    );
  }

  // Without an input there is nothing to say.
  return input === undefined
    ? []
    : [{ label: title, value: textOf(input, names, maximum) }];
}
