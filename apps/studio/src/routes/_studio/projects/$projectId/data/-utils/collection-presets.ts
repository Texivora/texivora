import type {
  CollectionField,
  CollectionFieldType,
  DateAutofill,
} from '@texivora/kernel';

/** What a new collection starts with; Blank has only a name. */
export const collectionPresets = {
  blank: {
    label: 'Blank',
    name: '',
    fields: [{ name: 'Name', type: 'text', required: true }],
  },
  posts: {
    label: 'Posts',
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text', required: true },
      { name: 'Summary', type: 'long-text' },
      { name: 'Cover', type: 'image' },
      { name: 'Published on', type: 'date', autofill: 'published' },
    ],
  },
  products: {
    label: 'Products',
    name: 'Products',
    fields: [
      { name: 'Name', type: 'text', required: true },
      { name: 'Description', type: 'long-text' },
      { name: 'Price', type: 'number' },
      { name: 'Photo', type: 'image' },
      { name: 'In stock', type: 'boolean' },
    ],
  },
  team: {
    label: 'Team members',
    name: 'Team members',
    fields: [
      { name: 'Name', type: 'text', required: true },
      { name: 'Role', type: 'text' },
      { name: 'Photo', type: 'image' },
      { name: 'Profile', type: 'link' },
    ],
  },
} satisfies Record<
  string,
  {
    label: string;
    name: string;
    fields: {
      name: string;
      type: Exclude<CollectionFieldType, 'choice' | 'reference'>;
      required?: boolean;
      autofill?: DateAutofill;
    }[];
  }
>;

export type CollectionPreset = keyof typeof collectionPresets;

export const fieldTypeLabels = {
  text: 'Text',
  'long-text': 'Long text',
  formatted: 'Formatted text',
  number: 'Number',
  boolean: 'Yes or no',
  date: 'Date',
  image: 'Image',
  link: 'Link',
  choice: 'Choice',
  reference: 'Reference',
} as const satisfies Record<CollectionFieldType, string>;

/** A preset's fields, each with an ID of its own. */
export function presetFields(preset: CollectionPreset): CollectionField[] {
  return collectionPresets[preset].fields.map((field) => ({
    required: false,
    ...field,
    id: crypto.randomUUID(),
  }));
}

/** A new field of a type, keeping the name and ID of the field it replaces. */
export function fieldOfType(
  field: Pick<CollectionField, 'id' | 'name' | 'required'>,
  type: CollectionFieldType,
): CollectionField {
  const { id, name, required } = field;

  if (type === 'choice') {
    return { id, name, required, type, options: ['Option 1'] };
  }

  // Saving asks for the collection, chosen next to the field.
  if (type === 'reference') {
    return { id, name, required, type, collectionId: '' };
  }

  return { id, name, required, type };
}
