import { stepWords } from '@texivora/queries';
import { Label } from '@texivora/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { useCollections } from '../../-hooks/collections';
import { useQueryEditor } from './editor';
import { StepRow, StepSection, StepSectionTitle } from './step-fields';

/** The collection the rows come from. */
export function SourceEditor() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const flow = editor.flow;

  if (!flow) {
    return null;
  }

  return (
    <StepSection>
      <StepSectionTitle>Rows of</StepSectionTitle>
      <Select
        value={flow.source.collectionId}
        onValueChange={(collectionId) =>
          editor.editFlow({ ...flow, source: { ...flow.source, collectionId } })
        }
      >
        <SelectTrigger size='sm' aria-label='Collection' className='w-full'>
          <SelectValue placeholder='A deleted collection' />
        </SelectTrigger>
        <SelectContent>
          {collections.map((collection) => (
            <SelectItem key={collection.id} value={collection.id}>
              {collection.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </StepSection>
  );
}

/** A joined collection, along its link, and whether rows without one stay. */
export function JoinEditor({ index }: { index: number }) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const flow = editor.flow;
  const join = flow?.joins[index];

  if (!flow || !join) {
    return null;
  }

  const id = `query-join-${index}-unmatched`;

  return (
    <StepSection>
      <StepSectionTitle>Joins</StepSectionTitle>
      <p className='text-sm'>
        {stepWords(flow, collections, { kind: 'join', index })}
      </p>
      <StepRow className='gap-2'>
        <Switch
          id={id}
          checked={join.keepUnmatched}
          onCheckedChange={(keepUnmatched) =>
            editor.editFlow({
              ...flow,
              joins: flow.joins.map((other, place) =>
                place === index ? { ...other, keepUnmatched } : other,
              ),
            })
          }
        />
        <Label htmlFor={id}>Keep rows without a match</Label>
      </StepRow>
    </StepSection>
  );
}
