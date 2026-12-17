import { startFlow } from '@texivora/queries';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Database } from 'lucide-react';
import { useCollections } from '../../-hooks/collections';
import { useQueryView } from '../../-hooks/query-view';
import { useQueryEditor } from './editor';
import { QueryNodeFrame } from './node-frame';

/** The only node in a new query; choosing data reveals the pipeline. */
export function CollectionNode() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const view = useQueryView();

  return (
    <QueryNodeFrame
      onClick={(event) => event.stopPropagation()}
      className='nodrag nopan flex flex-col justify-center gap-3 rounded-lg border bg-card p-4 text-card-foreground shadow-sm'
    >
      <h3 className='flex items-center gap-2 text-sm font-semibold'>
        <Database className='size-4' />
        Collection
      </h3>
      <p className='text-xs text-muted-foreground'>
        Choose the data to start your query.
      </p>
      <Select
        onValueChange={(collectionId) => {
          editor.editFlow(startFlow(collectionId));
          view.change({ step: undefined });
        }}
      >
        <SelectTrigger aria-label='Collection' className='w-full'>
          <SelectValue placeholder='Choose a collection' />
        </SelectTrigger>
        <SelectContent>
          {collections.map((collection) => (
            <SelectItem key={collection.id} value={collection.id}>
              {collection.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </QueryNodeFrame>
  );
}
