import { z } from 'zod';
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

/** Text of an element's own words, linked values and props, in order. */
export const textTemplate = z
  .array(z.union([z.string().min(1).max(2000), valueLink, propLink]))
  .min(1)
  .max(40);

export type ValueDisplay = z.infer<typeof valueDisplay>;
export type ValueLink = z.infer<typeof valueLink>;
export type PropLink = z.infer<typeof propLink>;
export type TextTemplate = z.infer<typeof textTemplate>;

/** Whether a piece of a text is a prop, not words or a linked value. */
export function isPropLink(
  part: TextTemplate[number] | undefined,
): part is PropLink {
  return typeof part === 'object' && 'prop' in part;
}

/** The variables an element's links name, in order, each once. */
export function linkedVariables(links: {
  text?: TextTemplate | undefined;
  image?: ValueLink | undefined;
  alt?: ValueLink | undefined;
  action?: ValueLink | undefined;
}) {
  const values = [
    ...(links.text ?? []).flatMap((part) =>
      typeof part === 'string' || isPropLink(part) ? [] : [part],
    ),
    links.image,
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
  show: (value: ValueLink | PropLink) => string,
) {
  return template
    .map((part) => (typeof part === 'string' ? part : show(part)))
    .join('');
}
