import { z } from 'zod';
import {
  type CollectionField,
  type CollectionFields,
  collectionField,
  fieldValueSchema,
  type ItemValue,
} from './collections';
import { pageAction } from './pages';

/**
 * The most removed fields one collection remembers. Past it, the oldest
 * whose values were erased are forgotten.
 */
export const maximumRetiredFields = 100;

/**
 * A field removed from a collection. Items keep its values, so an older
 * release that reads it still shows them, until they are erased.
 */
export const retiredCollectionField = z
  .object({
    field: collectionField,
    /** When it was removed, in milliseconds since 1970. */
    retiredAt: z.number().int().nonnegative(),
    /** When its values were erased, if they were. */
    erasedAt: z.number().int().nonnegative().nullable(),
  })
  .strict();

export const retiredCollectionFields = z
  .array(retiredCollectionField)
  .max(
    maximumRetiredFields,
    `A collection keeps ${maximumRetiredFields} removed fields. Erase the values of some before removing more.`,
  );

export type RetiredCollectionField = z.infer<typeof retiredCollectionField>;
export type RetiredCollectionFields = z.infer<typeof retiredCollectionFields>;

/**
 * The removed fields after `current` fields become `next`: fields left out
 * are retired, and retired fields listed again are restored. Past the limit,
 * the oldest erased fields are forgotten, since they hold no values.
 */
export function retireFields(
  current: CollectionFields,
  retired: RetiredCollectionFields,
  next: CollectionFields,
  retiredAt: number,
): RetiredCollectionFields {
  const listed = new Set(next.map((field) => field.id));
  const kept = [
    ...retired.filter((entry) => !listed.has(entry.field.id)),
    ...current
      .filter((field) => !listed.has(field.id))
      .map((field) => ({ field, retiredAt, erasedAt: null })),
  ];
  const forgettable = kept
    .filter((entry) => entry.erasedAt !== null)
    .sort((a, b) => a.retiredAt - b.retiredAt)
    .slice(0, Math.max(0, kept.length - maximumRetiredFields));

  return kept.filter((entry) => !forgettable.includes(entry));
}

/** Whether every value `from` takes still fits `to`. */
function keepsValues(from: CollectionField, to: CollectionField) {
  if (from.type !== to.type) {
    return false;
  }

  if (from.type === 'choice' && to.type === 'choice') {
    return from.options.every((option) => to.options.includes(option));
  }

  if (from.type === 'reference' && to.type === 'reference') {
    return from.collectionId === to.collectionId;
  }

  return true;
}

/**
 * Whether values of `previous` can become values of `field` at all. An item
 * ID means something only to a reference to the same collection, so no value
 * becomes a reference, and a reference becomes nothing else.
 */
function convertible(previous: CollectionField, field: CollectionField) {
  if (previous.type !== 'reference' && field.type !== 'reference') {
    return true;
  }

  return keepsValues(previous, field);
}

/**
 * Fields of `next` whose values need converting: their type changed, or
 * choices lost options, since `previous`, which lists the collection's
 * fields and its removed ones, so a restored field converts too.
 */
export function changedFields(
  previous: readonly CollectionField[],
  next: CollectionFields,
) {
  return next.flatMap((field) => {
    const before = previous.find((candidate) => candidate.id === field.id);

    return before && !keepsValues(before, field)
      ? [{ field, previous: before }]
      : [];
  });
}

/** Fields of `next` that are required now and were not in `current`. */
export function newlyRequiredFields(
  current: CollectionFields,
  next: CollectionFields,
) {
  return next.filter(
    (field) =>
      field.required &&
      !current.some(
        (candidate) => candidate.id === field.id && candidate.required,
      ),
  );
}

/** A stored value as words, for fields that take text. */
function valueText(value: unknown) {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number') {
    return String(value);
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  const link = pageAction.safeParse(value);

  if (!link.success) {
    return undefined;
  }

  switch (link.data.type) {
    case 'openUrl':
      return link.data.url;
    case 'email':
      return link.data.address;
    case 'call':
      return link.data.phone;
    default:
      return undefined;
  }
}

const numberText = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const trueWords = new Set(['yes', 'true', '1', 'on']);
const falseWords = new Set(['no', 'false', '0', 'off']);

/** What a stored value becomes in `field`'s type, before it is checked. */
function convertedCandidate(value: unknown, field: CollectionField) {
  const text = valueText(value);

  switch (field.type) {
    case 'text':
    case 'long-text':
    case 'formatted':
      return text;
    case 'number':
      if (typeof value === 'boolean') {
        return value ? 1 : 0;
      }

      return text !== undefined && numberText.test(text)
        ? Number(text)
        : undefined;
    case 'boolean':
      if (typeof value === 'number') {
        return value !== 0;
      }

      if (text === undefined) {
        return undefined;
      }

      if (trueWords.has(text.toLowerCase())) {
        return true;
      }

      return falseWords.has(text.toLowerCase()) ? false : undefined;
    case 'date':
      // An ISO date, or the date of an ISO date and time.
      return typeof value === 'string' ? value.trim().slice(0, 10) : undefined;
    case 'choice':
      return field.options.find(
        (option) => option.toLowerCase() === text?.toLowerCase(),
      );
    case 'link':
      if (text === undefined) {
        return undefined;
      }

      return text.includes('@') && !text.includes('/')
        ? { type: 'email', address: text }
        : { type: 'openUrl', url: text };
    default:
      return undefined;
  }
}

/**
 * A stored value of `previous` as `field` takes it: as it is when it fits,
 * converted when it can be, such as `"12"` to a number or `true` to `Yes`,
 * and otherwise nothing, which reads as empty. `previous` is `field` itself
 * when the field did not change.
 */
export function convertItemValue(
  value: unknown,
  field: CollectionField,
  previous: CollectionField,
): ItemValue | undefined {
  if (!convertible(previous, field)) {
    return undefined;
  }

  const schema = fieldValueSchema(field);
  const fits = schema.safeParse(value);

  if (fits.success) {
    return fits.data as ItemValue;
  }

  const converted = schema.safeParse(convertedCandidate(value, field));

  return converted.success ? (converted.data as ItemValue) : undefined;
}

/**
 * The values of removed fields in a stored item, which a save keeps so
 * older releases still read them. Erased fields keep nothing.
 */
export function retiredValues(
  retired: RetiredCollectionFields,
  stored: unknown,
): Record<string, unknown> {
  if (typeof stored !== 'object' || stored === null) {
    return {};
  }

  const values = stored as Record<string, unknown>;

  return Object.fromEntries(
    retired.flatMap((entry) =>
      entry.erasedAt === null && values[entry.field.id] !== undefined
        ? [[entry.field.id, values[entry.field.id]]]
        : [],
    ),
  );
}
