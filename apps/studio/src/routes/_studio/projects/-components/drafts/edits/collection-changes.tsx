import type { CollectionField } from '@texivora/kernel';
import { useAppEdits } from '../../../-hooks/app-edits';
import type { EditedCollection } from '../../../-utils/app-edits';
import { fieldTypeLabels } from '../../../$projectId/data/-utils/collection-presets';
import { Change, ChangeLabel, Changes, DetailChange, ShownOn } from './changes';

const autofillLabels = {
  created: 'filled in when created',
  published: 'filled in when published',
};

/** What differs between a collection and how the project has it, and where. */
export function CollectionChanges({
  collection: { name, address, before, fields, order, usedOn, ...effects },
}: {
  collection: EditedCollection;
}) {
  const added = fields.filter((field) => !field.before);
  const changed = fields.filter((field) => field.before && field.after);
  const removed = fields.filter((field) => !field.after);

  return (
    <>
      <Changes>
        <DetailChange label='Name' before={before.name} after={name} />
        <DetailChange label='Address' before={before.address} after={address} />
        {added.length > 0 && (
          <Change>
            <ChangeLabel className='text-success'>New fields</ChangeLabel>
            <FieldList fields={added} />
          </Change>
        )}
        {changed.length > 0 && (
          <Change>
            <ChangeLabel className='text-info'>Changed</ChangeLabel>
            <FieldList fields={changed} />
          </Change>
        )}
        {removed.length > 0 && (
          <Change>
            <ChangeLabel className='text-destructive'>Removed</ChangeLabel>
            <FieldList fields={removed} />
          </Change>
        )}
        {order && (
          <Change>
            <ChangeLabel>New order</ChangeLabel>
            <dd className='min-w-0 break-words'>{order.join(', ')}</dd>
          </Change>
        )}
        <ShownOn usedOn={usedOn} elsewhere={false} />
      </Changes>
      <CollectionWarnings {...effects} />
    </>
  );
}

function FieldList({ fields }: Pick<EditedCollection, 'fields'>) {
  return (
    <dd className='min-w-0'>
      <ul className='space-y-1 break-words'>
        {fields.map(({ id, before, after }) => (
          <li key={id}>
            {before && (
              <del className='block text-muted-foreground'>
                <FieldText field={before} />
              </del>
            )}
            {after && <FieldText field={after} />}
          </li>
        ))}
      </ul>
    </dd>
  );
}

/** A field with its type and what else is set about it. */
function FieldText({ field }: { field: CollectionField }) {
  const { review } = useAppEdits();
  const names = review.data?.collectionNames ?? {};

  return `${field.name} (${[
    fieldTypeText(field, names),
    ...(field.required ? ['required'] : []),
  ].join(', ')})`;
}

function fieldTypeText(field: CollectionField, names: Record<string, string>) {
  const label = fieldTypeLabels[field.type].toLowerCase();

  switch (field.type) {
    case 'choice':
      return `${label} of ${field.options.join(', ')}`;
    case 'reference':
      return `${label} to ${names[field.collectionId] ?? 'a deleted collection'}`;
    case 'date':
      return field.autofill
        ? `${label}, ${autofillLabels[field.autofill]}`
        : label;
    default:
      return label;
  }
}

/** How many emptied values the chosen items of the draft have again. */
function filledInText(filledIn: number, lost: number) {
  if (filledIn < lost) {
    return `The items below fill in ${filledIn} of them again.`;
  }

  return lost === 1
    ? 'The item below fills it in again.'
    : 'The items below fill them in again.';
}

/** What accepting what is chosen does to the items that are there. */
function CollectionWarnings({
  emptied,
  missing,
}: Pick<EditedCollection, 'emptied' | 'missing'>) {
  const { chosen } = useAppEdits();

  /** How many of some items are accepted too. */
  function countChosen(itemIds: readonly string[]) {
    return itemIds.filter((id) => chosen.includes(id)).length;
  }

  const lacking = missing
    .map(({ items, filledBy, ...field }) => ({
      ...field,
      items: items - countChosen(filledBy),
    }))
    .filter(({ items }) => items > 0);

  if (emptied.length === 0 && lacking.length === 0) {
    return null;
  }

  return (
    <ul className='space-y-1 rounded-md bg-warning-muted p-2 text-xs'>
      {emptied.map(({ fieldId, name, lost, filledBy, values, examples }) => (
        <li key={fieldId}>
          {lost} of {values} {name} values can’t be converted and will be
          emptied, such as{' '}
          {examples.map((example) => `“${example}”`).join(', ')}.
          {countChosen(filledBy) > 0 &&
            ` ${filledInText(countChosen(filledBy), lost)}`}
        </li>
      ))}
      {lacking.map(({ fieldId, name, items }) => (
        <li key={fieldId}>
          {items === 1
            ? `1 item has no ${name}, so it can’t be published again until that is filled in.`
            : `${items} items have no ${name}, so they can’t be published again until that is filled in.`}
        </li>
      ))}
    </ul>
  );
}
