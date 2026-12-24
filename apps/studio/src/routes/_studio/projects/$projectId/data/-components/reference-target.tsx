import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useCollections } from '../../../-hooks/collections';

/**
 * The collection a reference field points at: another of the project's, or
 * the one being edited, so items can point at each other.
 */
export function ReferenceTarget({
  label,
  collectionId,
  ownId,
  invalid,
  onChange,
}: {
  label: string;
  /** Empty until one is chosen. */
  collectionId: string;
  /** The collection being edited; absent while it is new. */
  ownId: string | undefined;
  invalid: boolean;
  onChange: (collectionId: string) => void;
}) {
  const collections = useCollections();

  return (
    <Select value={collectionId} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        aria-invalid={invalid}
        className='w-full'
      >
        <SelectValue placeholder='Choose the collection it points at' />
      </SelectTrigger>
      <SelectContent>
        {collections.map((collection) => (
          <SelectItem key={collection.id} value={collection.id}>
            {collection.id === ownId
              ? `${collection.name} (this collection)`
              : collection.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
