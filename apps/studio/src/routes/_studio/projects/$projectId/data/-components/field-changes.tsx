import type { CollectionField } from '@texivora/kernel';
import { TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import type {
  FieldsPreview,
  ProjectCollection,
} from '../../../-utils/collections';
import { RemovedField } from './removed-field';

function quoted(examples: string[]) {
  return examples.map((example) => `“${example}”`).join(', ');
}

/**
 * What saving would do to live items, shown before a save that empties
 * values or leaves a newly required field empty.
 */
export function FieldChangesReview({ preview }: { preview: FieldsPreview }) {
  const lost = preview.changes.filter((change) => change.lost > 0);
  const missing = preview.required.filter((entry) => entry.missing > 0);

  return (
    <div
      role='alert'
      className='flex gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm'
    >
      <TriangleAlert className='mt-0.5 size-4 shrink-0 text-amber-600' />
      <div className='space-y-1'>
        <p className='font-medium'>Saving changes live items</p>
        <ul className='space-y-1 text-muted-foreground'>
          {lost.map((change) => (
            <li key={change.fieldId}>
              {change.lost} of {change.values} {change.name} values can’t be
              converted and will be emptied, such as {quoted(change.examples)}.
            </li>
          ))}
          {missing.map((entry) => (
            <li key={entry.fieldId}>
              {entry.missing === 1
                ? `1 item has no ${entry.name}`
                : `${entry.missing} items have no ${entry.name}`}
              , so it can’t be published again until it’s filled in.
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The collection's removed fields, whose values items keep for older
 * releases. Each can be listed again, or have its values erased.
 */
export function RemovedFields({
  collection,
  listed,
  editing,
  full,
  onRestore,
}: {
  collection: ProjectCollection;
  /** IDs of the fields the form lists, including ones restored in it. */
  listed: readonly string[];
  /** Whether the form has unsaved changes. */
  editing: boolean;
  /** Whether the form already lists as many fields as a collection takes. */
  full: boolean;
  onRestore: (field: CollectionField) => void;
}) {
  const headingId = useId();
  const removed = collection.retiredFields.filter(
    (entry) => !listed.includes(entry.field.id),
  );

  if (removed.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className='space-y-2'>
      <div>
        <h3 id={headingId} className='text-sm font-medium'>
          Removed fields
        </h3>
        <p className='text-xs text-muted-foreground'>
          Items keep these values, so older releases still show them. Restore a
          field to use it again, or erase its values for good.
        </p>
      </div>
      <ul className='space-y-1'>
        {removed.map(({ field, erasedAt }) => (
          <RemovedField
            key={field.id}
            collection={collection}
            field={field}
            erased={erasedAt !== null}
            editing={editing}
            full={full}
            onRestore={() => onRestore(field)}
          />
        ))}
      </ul>
    </section>
  );
}
