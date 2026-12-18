import { columnsAt, type FlowOrdering } from '@texivora/queries';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useCollections } from '../../-hooks/collections';
import { ColumnSelect, referenceKey } from './column-select';
import { useQueryEditor } from './editor';
import {
  AddRowButton,
  RemoveRowButton,
  StepRow,
  StepSection,
  StepSectionTitle,
} from './step-fields';

/** The columns rows are sorted by, each ascending or descending. */
export function SortEditor() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const flow = editor.flow;
  const sort = flow?.sort;

  if (!flow || !sort) {
    return null;
  }

  function change(next: FlowOrdering[]) {
    if (flow) {
      editor.editFlow({ ...flow, sort: next });
    }
  }

  const first = columnsAt(flow, collections, { kind: 'sort' })[0];

  return (
    <StepSection>
      <StepSectionTitle>Sort by</StepSectionTitle>
      {sort.map((ordering, index) => (
        <StepRow key={referenceKey(ordering.reference)}>
          <ColumnSelect
            step={{ kind: 'sort' }}
            value={ordering.reference}
            label={`Sort column ${index + 1}`}
            onChange={(reference) =>
              change(
                sort.map((other, place) =>
                  place === index ? { ...other, reference } : other,
                ),
              )
            }
          />
          <Select
            value={ordering.direction}
            onValueChange={(direction) =>
              change(
                sort.map((other, place) =>
                  place === index
                    ? {
                        ...other,
                        direction: direction as FlowOrdering['direction'],
                      }
                    : other,
                ),
              )
            }
          >
            <SelectTrigger
              size='sm'
              aria-label={`Direction of sort column ${index + 1}`}
              className='w-32'
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='asc'>Ascending</SelectItem>
              <SelectItem value='desc'>Descending</SelectItem>
            </SelectContent>
          </Select>
          <RemoveRowButton
            aria-label={`Remove sort column ${index + 1}`}
            onClick={() =>
              change(sort.filter((_other, place) => place !== index))
            }
          />
        </StepRow>
      ))}
      {first && (
        <AddRowButton
          onClick={() =>
            change([...sort, { reference: first.reference, direction: 'asc' }])
          }
        >
          Add column
        </AddRowButton>
      )}
    </StepSection>
  );
}
