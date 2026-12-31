import type { SourceCell } from '@texivora/editor-plugin';
import { z } from 'zod';

const inputName = z.string().min(1).max(60);

/** What a check can say about a value. */
export const comparison = z.enum([
  'empty',
  'notEmpty',
  'equal',
  'notEqual',
  'contains',
  'more',
  'less',
]);
export type Comparison = z.infer<typeof comparison>;

const check = z.strictObject({
  /** The input that it looks at. */
  input: inputName,
  is: comparison,
  /** What the value is compared with, unless it is only about being empty. */
  than: z.string().max(500).optional(),
});
export type Check = z.infer<typeof check>;

const rule = z.strictObject({
  /** Whether all of its checks have to be true, or one of them. */
  join: z.enum(['and', 'or']),
  checks: z.array(check).min(1).max(10),
  /** The input that it gives, or null for nothing. */
  gives: inputName.nullable(),
});

/** Rules from the first to the last, of which the first true one decides. */
export const conditionSettings = z.strictObject({
  rules: z.array(rule).min(1).max(20),
  /** The input that shows when no rule is true, or null for nothing. */
  otherwise: inputName.nullable(),
});
export type ConditionSettings = z.infer<typeof conditionSettings>;

export type ReadInput = (name: string) => SourceCell | undefined;

/** Whether a check needs something to compare with. */
export function comparesWith(is: Comparison) {
  return is !== 'empty' && is !== 'notEmpty';
}

/** Where a link leads, as data holds it: an action, or only an address. */
function addressIn(value: string) {
  try {
    const { url } = z.object({ url: z.string() }).parse(JSON.parse(value));

    return url;
  } catch {
    return value;
  }
}

function wordsOf(cell: SourceCell | undefined) {
  if (!cell || cell.value === null) {
    return '';
  }

  return cell.type === 'link' && typeof cell.value === 'string'
    ? addressIn(cell.value)
    : String(cell.value);
}

function toNumber(words: string) {
  return words.trim() === '' ? Number.NaN : Number(words);
}

/** How one compares with another: as numbers if both are, otherwise as words. */
function order(one: string, other: string) {
  const difference = toNumber(one) - toNumber(other);

  return Number.isNaN(difference)
    ? one.localeCompare(other, 'en', { sensitivity: 'accent' })
    : difference;
}

function isTrue({ input, is, than = '' }: Check, read: ReadInput) {
  const words = wordsOf(read(input));

  switch (is) {
    case 'empty':
      return words === '';
    case 'notEmpty':
      return words !== '';
    case 'equal':
      return order(words, than) === 0;
    case 'notEqual':
      return order(words, than) !== 0;
    case 'contains':
      return than !== '' && words.toLowerCase().includes(than.toLowerCase());
    // Nothing is neither more nor less than something.
    case 'more':
      return words !== '' && order(words, than) > 0;
    case 'less':
      return words !== '' && order(words, than) < 0;
  }
}

/** The names of the values that a rule can show. */
export function givenInputs(settings: unknown) {
  const { data } = conditionSettings.safeParse(settings);
  const given = data
    ? [...data.rules.map(({ gives }) => gives), data.otherwise]
    : [];

  return [...new Set(given.filter((name) => name !== null))];
}

/** What the rules give for these values, or nothing. */
export function decide(settings: ConditionSettings, read: ReadInput) {
  const first = settings.rules.find(({ join, checks }) =>
    join === 'and'
      ? checks.every((item) => isTrue(item, read))
      : checks.some((item) => isTrue(item, read)),
  );
  const chosen = first ? first.gives : settings.otherwise;

  return chosen === null ? undefined : read(chosen);
}
