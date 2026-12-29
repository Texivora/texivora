import { z } from 'zod';
import { type PageAction, pageAction } from './pages';
import { slugFromName } from './sites';

/** The most fields one collection has. */
export const maximumCollectionFields = 30;
/** The most collections one project has. */
export const maximumCollections = 50;
/** The most items one collection has. */
export const maximumCollectionItems = 1000;
/** The most bytes one item's values take as JSON. */
export const maximumItemValuesSize = 64 * 1024;
/** The most characters one formatted text has. */
export const maximumFormattedText = 40_000;
/** How many made-up items a new collection's development data starts with. */
export const sampleItemCount = 3;
export const sampleItemAmount = z
  .number()
  .int()
  .min(1)
  .max(100)
  .default(sampleItemCount);

/**
 * Which data an item belongs to: development data, which builders design
 * with, or live data, the real content that published sites show.
 */
export const itemEnvironment = z.enum(['development', 'live']);

/** What a field holds. */
export const collectionFieldType = z.enum([
  'text',
  'long-text',
  // Markdown, shown with its headings, lists and code.
  'formatted',
  'number',
  'boolean',
  'date',
  'image',
  'link',
  'choice',
  'reference',
]);

export const collectionName = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(60, 'Use 60 characters or fewer.');

/** A collection's or item's address segment, such as `posts` or `hello-world`. */
export const collectionSlug = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/,
    'Use up to 64 lowercase letters, numbers or hyphens, starting and ending with a letter or number.',
  );

const fieldName = z
  .string()
  .trim()
  .min(1, 'Enter a field name.')
  .max(60, 'Use 60 characters or fewer.');
const choiceOption = z
  .string()
  .trim()
  .min(1, 'Enter an option.')
  .max(60, 'Use 60 characters or fewer.');
// A field's ID never changes, so renaming a field keeps its bindings.
const fieldBase = {
  id: z.uuid(),
  name: fieldName,
  // Required fields must be filled in before an item is published.
  required: z.boolean().default(false),
};

/** When a date field left empty takes the day's date on its own. */
export const dateAutofill = z.enum(['created', 'published']);

/** One typed field of a collection. */
export const collectionField = z.discriminatedUnion('type', [
  z.object({ ...fieldBase, type: z.literal('text') }).strict(),
  z.object({ ...fieldBase, type: z.literal('long-text') }).strict(),
  z.object({ ...fieldBase, type: z.literal('formatted') }).strict(),
  z.object({ ...fieldBase, type: z.literal('number') }).strict(),
  z.object({ ...fieldBase, type: z.literal('boolean') }).strict(),
  z
    .object({
      ...fieldBase,
      type: z.literal('date'),
      autofill: dateAutofill.optional(),
    })
    .strict(),
  z.object({ ...fieldBase, type: z.literal('image') }).strict(),
  z.object({ ...fieldBase, type: z.literal('link') }).strict(),
  z
    .object({
      ...fieldBase,
      type: z.literal('choice'),
      options: z
        .array(choiceOption)
        .min(1, 'Add an option.')
        .max(50, 'Use 50 options or fewer.')
        .refine(
          (options) => new Set(options).size === options.length,
          'Options must be different.',
        ),
    })
    .strict(),
  // Points at an item of a collection in the same project, which can be
  // this one, so queries can join the two.
  z
    .object({
      ...fieldBase,
      type: z.literal('reference'),
      collectionId: z.uuid('Choose a collection.'),
    })
    .strict(),
]);

/**
 * A collection's fields as stored, in the order Studio shows them. Ones
 * saved before a collection needed a field may have none.
 */
export const storedCollectionFields = z
  .array(collectionField)
  .max(
    maximumCollectionFields,
    `Use ${maximumCollectionFields} fields or fewer.`,
  )
  .superRefine((fields, context) => {
    const ids = new Set<string>();
    const names = new Set<string>();

    for (const [index, field] of fields.entries()) {
      const name = field.name.toLowerCase();

      if (ids.has(field.id)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Each field needs its own ID.',
        });
      }

      if (names.has(name)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'name'],
          message: 'Each field needs its own name.',
        });
      }

      ids.add(field.id);
      names.add(name);
    }
  });

/** A collection's fields as it is saved: at least one. */
export const collectionFields = storedCollectionFields.min(
  1,
  'Add at least one field.',
);

export type CollectionFieldType = z.infer<typeof collectionFieldType>;
export type DateAutofill = z.infer<typeof dateAutofill>;
export type ItemEnvironment = z.infer<typeof itemEnvironment>;
export type CollectionField = z.infer<typeof collectionField>;
export type CollectionFields = z.infer<typeof collectionFields>;
/**
 * One field's value: text, a date or a choice, a number, yes or no, a link,
 * or the ID of an image or an item.
 */
export type ItemValue = string | number | boolean | PageAction;
/** An item's values by field ID. Fields with no value are left out. */
export type ItemValues = Record<string, ItemValue>;

const valueSchemas = {
  text: z.string().trim().max(500),
  'long-text': z.string().trim().max(10_000),
  formatted: z.string().trim().max(maximumFormattedText),
  number: z.number().finite(),
  boolean: z.boolean(),
  date: z.iso.date(),
  // An image in the project's asset library.
  image: z.uuid(),
  // The same intent a clickable element has, so a bound action takes it as is.
  link: pageAction.refine(({ type }) => type !== 'plugin', {
    message: 'A link opens something. An action of a plugin does not.',
  }),
  // An item of the field's collection, in the same data as the item itself.
  reference: z.uuid(),
} as const satisfies Record<Exclude<CollectionFieldType, 'choice'>, z.ZodType>;

/** The values a field takes, as its type and options say. */
export function fieldValueSchema(field: CollectionField) {
  return field.type === 'choice'
    ? z.enum(field.options as [string, ...string[]])
    : valueSchemas[field.type];
}

function isEmpty(value: unknown) {
  return value === undefined || value === '';
}

/**
 * The schema of an item's values for these fields. Values of fields the
 * collection no longer has are dropped. Drafts may leave required fields
 * empty; `complete` requires them, as publishing does.
 */
export function itemValues(
  fields: CollectionFields,
  { complete = false }: { complete?: boolean } = {},
) {
  const shape = Object.fromEntries(
    fields.map((field) => [field.id, fieldValueSchema(field).optional()]),
  );

  return z
    .object(shape)
    .superRefine((values, context) => {
      if (!complete) {
        return;
      }

      for (const field of fields) {
        if (field.required && isEmpty(values[field.id])) {
          context.addIssue({
            code: 'custom',
            path: [field.id],
            message: `Fill in ${field.name}.`,
          });
        }
      }
    })
    .transform(withoutEmpty);
}

// Fields with no value are left out rather than stored as undefined.
function withoutEmpty(values: Record<string, ItemValue | undefined>) {
  const kept: ItemValues = {};

  for (const [id, value] of Object.entries(values)) {
    if (value !== undefined) {
      kept[id] = value;
    }
  }

  return kept;
}

/**
 * Stored values as the collection's fields read them now. Values of removed
 * fields, or that no longer fit a field whose type changed, read as empty.
 */
export function readItemValues(
  fields: CollectionFields,
  stored: unknown,
): ItemValues {
  if (typeof stored !== 'object' || stored === null) {
    return {};
  }

  const values = stored as Record<string, unknown>;

  return Object.fromEntries(
    fields.flatMap((field) => {
      const parsed = fieldValueSchema(field).safeParse(values[field.id]);

      return parsed.success && parsed.data !== undefined
        ? [[field.id, parsed.data as ItemValue]]
        : [];
    }),
  );
}

/**
 * A made-up value for the `number`th sample item; images, links and
 * references have none.
 */
function sampleValue(
  field: CollectionField,
  number: number,
): ItemValue | undefined {
  switch (field.type) {
    case 'text':
      return `${field.name} ${number}`;
    case 'long-text':
      return `Sample ${field.name.toLowerCase()} for item ${number}.`;
    case 'formatted':
      return `## ${field.name} ${number}\n\nSome **bold** words and a list:\n\n- One\n- Two`;
    case 'number':
      return number * 10;
    case 'boolean':
      return number % 2 === 1;
    case 'date':
      return `2026-0${number}-15`;
    case 'choice':
      return field.options[(number - 1) % field.options.length];
    default:
      return undefined;
  }
}

/**
 * Made-up values for development items, so a collection has something to
 * design with before it holds real content. Each item's text names its
 * field and number, such as `Title 2`.
 */
export function sampleItemValues(
  fields: CollectionFields,
  count = sampleItemCount,
): ItemValues[] {
  return Array.from({ length: sampleItemAmount.parse(count) }, (_, index) =>
    Object.fromEntries(
      fields.flatMap((field) => {
        const value = sampleValue(field, index + 1);

        return value === undefined ? [] : [[field.id, value]];
      }),
    ),
  );
}

/**
 * The first address free of `taken`, adding `-2`, `-3` and so on to `base`
 * until one is, within the 64 characters an address has.
 */
export function freeSlug(base: string, taken: ReadonlySet<string>) {
  let slug = base;

  for (let number = 2; taken.has(slug); number += 1) {
    const suffix = `-${number}`;
    slug = `${base.slice(0, 64 - suffix.length).replace(/-+$/, '')}${suffix}`;
  }

  return slug;
}

/** The address an item gets from its title, before it is made free. */
export function itemSlugBase(fields: CollectionFields, values: ItemValues) {
  const title = itemTitle(fields, values).trim();

  return title ? slugFromName(title) : 'item';
}

/**
 * An item's values with `today` in each empty date field that fills in at
 * this moment. A date already there stays, so publishing again keeps the
 * first one. Returns the same object when nothing was filled in.
 */
export function autofilledValues(
  fields: CollectionFields,
  values: ItemValues,
  moment: DateAutofill,
  today: string,
): ItemValues {
  const filled = fields.filter(
    (field) =>
      field.type === 'date' &&
      field.autofill === moment &&
      isEmpty(values[field.id]),
  );

  return filled.length > 0
    ? {
        ...values,
        ...Object.fromEntries(filled.map((field) => [field.id, today])),
      }
    : values;
}

/** Required fields an item leaves empty, by name, so publishing can say which. */
export function missingRequiredFields(
  fields: CollectionFields,
  values: ItemValues,
) {
  return fields
    .filter((field) => field.required && isEmpty(values[field.id]))
    .map((field) => field.name);
}

/** The text an item's address is derived from: its first text field. */
export function itemTitle(fields: CollectionFields, values: ItemValues) {
  const field = fields.find((candidate) => candidate.type === 'text');
  const value = field ? values[field.id] : undefined;

  return typeof value === 'string' ? value : '';
}

/** An item another item points at, by its collection. */
export type ReferencedItem = { collectionId: string; itemId: string };

/**
 * The assets, pages and items an item's values point at, which must stay in
 * the project. Items are in the same data as the item pointing at them.
 */
export function itemReferences(fields: CollectionFields, values: ItemValues) {
  const assetIds: string[] = [];
  const pageIds: string[] = [];
  const items: ReferencedItem[] = [];

  for (const field of fields) {
    const value = values[field.id];

    if (field.type === 'image' && typeof value === 'string') {
      assetIds.push(value);
    }

    if (field.type === 'reference' && typeof value === 'string') {
      items.push({ collectionId: field.collectionId, itemId: value });
    }

    if (
      field.type === 'link' &&
      typeof value === 'object' &&
      value !== null &&
      'type' in value &&
      value.type === 'navigate' &&
      'pageId' in value &&
      typeof value.pageId === 'string'
    ) {
      pageIds.push(value.pageId);
    }
  }

  return { assetIds, pageIds, items };
}

/** The collections a collection's reference fields point at, besides itself. */
export function referencedCollections(
  collectionId: string,
  fields: readonly CollectionField[],
) {
  return [
    ...new Set(
      fields.flatMap((field) =>
        field.type === 'reference' && field.collectionId !== collectionId
          ? [field.collectionId]
          : [],
      ),
    ),
  ];
}

/** How a filter compares an item's value of a field. */
export const itemFilterOperator = z.enum([
  'contains',
  'is',
  'isNot',
  'less',
  'greater',
  'empty',
  'notEmpty',
]);

export type ItemFilterOperator = z.infer<typeof itemFilterOperator>;

/** The comparisons each field type takes, the first being its default. */
export const itemFilterOperators: Record<
  CollectionFieldType,
  readonly ItemFilterOperator[]
> = {
  text: ['contains', 'is', 'isNot', 'empty', 'notEmpty'],
  'long-text': ['contains', 'is', 'isNot', 'empty', 'notEmpty'],
  formatted: ['contains', 'empty', 'notEmpty'],
  number: ['is', 'isNot', 'less', 'greater', 'empty', 'notEmpty'],
  boolean: ['is', 'empty', 'notEmpty'],
  date: ['is', 'less', 'greater', 'empty', 'notEmpty'],
  choice: ['is', 'isNot', 'empty', 'notEmpty'],
  image: ['notEmpty', 'empty'],
  link: ['notEmpty', 'empty'],
  reference: ['notEmpty', 'empty'],
};

/** Whether a comparison needs a value to compare with. */
export function filterTakesValue(operator: ItemFilterOperator) {
  return operator !== 'empty' && operator !== 'notEmpty';
}

/**
 * One condition items must meet: a field, a comparison and, unless it asks
 * whether the field is empty, a value written as text. A number is its
 * digits, a date `YYYY-MM-DD` and a yes-or-no value `true` or `false`.
 */
export const itemFilter = z.object({
  field: z.uuid(),
  operator: itemFilterOperator,
  value: z.string().max(200).optional(),
});

export const maximumItemFilters = 10;
export const itemFilters = z.array(itemFilter).max(maximumItemFilters);

export type ItemFilter = z.infer<typeof itemFilter>;
