import { z } from 'zod';
import { pageAction } from './page-actions';
import { variableId } from './variables';

/**
 * How a linked value reads on a page. Each option applies only to values it
 * fits: a date format to dates, a number format to numbers.
 */
export const valueDisplay = z
  .object({
    /** A date as `Mar 4, 2026`, `March 4, 2026`, `3/4/26` or `2026-03-04`. */
    date: z.enum(['medium', 'long', 'short', 'iso']).optional(),
    /** Digits after the point, 0 to 6; left out, as stored. */
    decimals: z.number().int().min(0).max(6).optional(),
    /** Separates thousands, as in `1,234`. */
    grouping: z.boolean().optional(),
    case: z.enum(['upper', 'lower', 'title', 'sentence']).optional(),
    /** At most this many characters, then an ellipsis. */
    truncate: z.number().int().min(1).max(2000).optional(),
    /** What shows when there is no value. */
    empty: z.string().max(200).optional(),
  })
  .strict();

/**
 * A value from a variable: one of its columns, by the key links name
 * columns by, such as a field's ID or a name given with AS. Inside a
 * component filled from the same list it is the copy's own row; elsewhere,
 * the first row's.
 */
export const valueLink = z
  .object({
    variable: variableId,
    column: z.string().min(1).max(100),
    display: valueDisplay.optional(),
  })
  .strict();

/** What names a prop of a component. */
export const propId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);

/** In a component's main design, the value a copy gives one of its props. */
export const propLink = z
  .object({ prop: propId, display: valueDisplay.optional() })
  .strict();

/** Words of a text that open something when pressed. */
export const wordLink = z
  .object({ words: z.string().min(1).max(2000), action: pageAction })
  .strict();

/** An image in the project's library. */
export const libraryImage = z.strictObject({
  type: z.literal('asset'),
  assetId: z.uuid(),
});

/** What people name a setting, a plugin or something of it by. */
export const settingName = z.string().min(1).max(60);
/** The most characters of a text that a plugin gets. */
export const maximumElementText = 2000;
/** What people can set of something that a plugin brings. */
export const plainValue = z.union([
  z.string().max(maximumElementText),
  z.number(),
  z.boolean(),
]);

/** A value set in Studio, for what a plugin draws or decides. */
export const elementValue = z.union([plainValue, libraryImage]);

const plainInput = z.strictObject({ value: elementValue });

/**
 * A value that a plugin gives, such as one that depends on others. The page
 * keeps which plugin it is and what it needs, and never what it gave.
 */
export type ValueSource = {
  source: { plugin: string; author: string; key: string };
  /** The values that it looks at, by a name that only the plugin knows. */
  inputs: Readonly<Record<string, SourceInput>>;
  /** What someone chose for it, which only the plugin can read. */
  settings?: z.infer<ReturnType<typeof z.json>> | undefined;
};
export type SourceInput =
  | z.infer<typeof plainInput>
  | ValueLink
  | PropLink
  | ValueSource;

/** How deep a value can depend on others that plugins give. */
const maximumSourceDepth = 4;

function sourceSchema(depth: number): z.ZodType<ValueSource, ValueSource> {
  const input = z.union([
    plainInput,
    valueLink,
    propLink,
    ...(depth < maximumSourceDepth ? [sourceSchema(depth + 1)] : []),
  ]);

  return z.strictObject({
    source: z.strictObject({
      plugin: settingName,
      author: settingName,
      key: settingName,
    }),
    inputs: z
      .record(settingName, input)
      .refine((inputs) => Object.keys(inputs).length <= 60, {
        error: 'Use up to 60 values.',
      }),
    settings: z
      .json()
      .refine((settings) => JSON.stringify(settings).length <= 20000, {
        error: 'These settings are too long.',
      })
      .optional(),
  });
}

export const valueSource = sourceSchema(1);

/**
 * Text of an element's own words, links, linked values, props and values
 * that plugins give, in order.
 */
export const textTemplate = z
  .array(
    z.union([
      z.string().min(1).max(2000),
      valueLink,
      propLink,
      wordLink,
      valueSource,
    ]),
  )
  .min(1)
  .max(40);

export type ValueDisplay = z.infer<typeof valueDisplay>;
export type ValueLink = z.infer<typeof valueLink>;
export type PropLink = z.infer<typeof propLink>;
export type WordLink = z.infer<typeof wordLink>;
export type TextTemplate = z.infer<typeof textTemplate>;
export type ElementValue = z.infer<typeof elementValue>;

/** Whether a piece of a text is a prop, not words or a linked value. */
export function isPropLink(
  part: TextTemplate[number] | undefined,
): part is PropLink {
  return typeof part === 'object' && 'prop' in part;
}

/** Whether a piece of a text is words that open something. */
export function isWordLink(part: unknown): part is WordLink {
  return typeof part === 'object' && part !== null && 'words' in part;
}

/** Whether a piece of a text is a value from a variable. */
export function isValueLink(part: unknown): part is ValueLink {
  return typeof part === 'object' && part !== null && 'variable' in part;
}

/** Whether a value, or a piece of a text, is one that a plugin gives. */
export function isValueSource(from: unknown): from is ValueSource {
  return typeof from === 'object' && from !== null && 'source' in from;
}

/** Every field and prop that something reads, also those inside others. */
export function sourceLinks(from: SourceInput): (ValueLink | PropLink)[] {
  if (isValueSource(from)) {
    return Object.values(from.inputs).flatMap(sourceLinks);
  }

  return 'value' in from ? [] : [from];
}

/** The values set in Studio that a plugin can give. */
export function plainInputs(from: SourceInput): ElementValue[] {
  if (isValueSource(from)) {
    return Object.values(from.inputs).flatMap(plainInputs);
  }

  return 'value' in from ? [from.value] : [];
}

/** Joins neighbouring words and drops empty ones. */
export function joinedWords<Part extends object>(parts: (string | Part)[]) {
  const joined: (string | Part)[] = [];

  for (const part of parts) {
    const last = joined.at(-1);

    if (typeof part === 'string' && typeof last === 'string') {
      joined[joined.length - 1] = `${last}${part}`;
    } else if (part !== '') {
      joined.push(part);
    }
  }

  return joined;
}

/**
 * A text's words and links, when that is all it holds: a text without data,
 * or one whose values are already in place. Undefined for other texts and
 * those of only words.
 */
export function textPieces(
  template: TextTemplate | undefined,
): (string | WordLink)[] | undefined {
  const pieces = template?.flatMap((part) =>
    typeof part === 'string' || isWordLink(part) ? [part] : [],
  );

  return pieces?.length === template?.length && pieces?.some(isWordLink)
    ? pieces
    : undefined;
}

/**
 * Linked words as they are drawn. Their spaces collapse, so that the underline
 * ends with the last word of a line, and this keeps those that are repeated.
 */
export function drawnLinkWords(words: string) {
  return words.replaceAll(
    /[ \t]{2,}/g,
    (spaces) => `${'\u00a0'.repeat(spaces.length - 1)} `,
  );
}

/** The variables an element's plain links name, in order, each once. */
export function linkedVariables(links: {
  text?: TextTemplate | undefined;
  image?: ValueLink | ValueSource | undefined;
  alt?: ValueLink | undefined;
  action?: ValueLink | undefined;
}) {
  const values = [
    ...(links.text ?? []).filter(isValueLink),
    isValueLink(links.image) ? links.image : undefined,
    links.alt,
    links.action,
  ];

  return [
    ...new Set(values.flatMap((value) => (value ? [value.variable] : []))),
  ];
}

/** The words of a template with each value shown by `show`. */
export function templateText(
  template: TextTemplate,
  show: (value: ValueLink | PropLink | ValueSource) => string,
) {
  return template
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }

      return isWordLink(part) ? part.words : show(part);
    })
    .join('');
}
