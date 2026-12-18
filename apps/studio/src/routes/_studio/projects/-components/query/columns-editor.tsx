import {
  columnsAt,
  type FlowColumn,
  sameReference,
  sourceLabel,
} from '@texivora/queries';
import { Input } from '@texivora/ui/components/input';
import { useCollections } from '../../-hooks/collections';
import { ColumnSelect } from './column-select';
import { useQueryEditor } from './editor';
import {
  AddRowButton,
  RemoveRowButton,
  StepRow,
  StepSection,
  StepSectionTitle,
} from './step-fields';

/** The columns kept, in order, each with the name it is shown with. */
export function ColumnsEditor() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const flow = editor.flow;
  const columns = flow?.columns;

  if (!flow || !columns) {
    return null;
  }

  function change(next: FlowColumn[]) {
    if (flow) {
      editor.editFlow({ ...flow, columns: next });
    }
  }

  const choices = columnsAt(flow, collections, { kind: 'columns' });
  const unused = choices.find(
    (choice) =>
      !columns.some(
        (column) =>
          column.type === 'reference' &&
          sameReference(column.reference, choice.reference),
      ),
  );

  return (
    <StepSection>
      <StepSectionTitle>Keep</StepSectionTitle>
      {columns.map((column, index) => (
        <StepRow
          // biome-ignore lint/suspicious/noArrayIndexKey: a column is its place in the list.
          key={index}
        >
          {column.type === 'all' ? (
            <span className='min-w-0 flex-1 truncate text-sm'>
              {column.source === null
                ? 'All columns'
                : `All of ${sourceLabel(flow, collections, column.source)}`}
            </span>
          ) : (
            <>
              <ColumnSelect
                step={{ kind: 'columns' }}
                value={column.reference}
                label={`Column ${index + 1}`}
                onChange={(reference) =>
                  change(
                    columns.map((other, place) =>
                      place === index ? { ...column, reference } : other,
                    ),
                  )
                }
              />
              <Input
                aria-label={`Name of column ${index + 1}`}
                value={column.name ?? ''}
                placeholder='Same name'
                className='h-8 w-32'
                onChange={(event) =>
                  change(
                    columns.map((other, place) =>
                      place === index
                        ? { ...column, name: event.currentTarget.value || null }
                        : other,
                    ),
                  )
                }
              />
            </>
          )}
          <RemoveRowButton
            aria-label={`Remove column ${index + 1}`}
            onClick={() =>
              change(columns.filter((_other, place) => place !== index))
            }
          />
        </StepRow>
      ))}
      {unused && (
        <AddRowButton
          onClick={() =>
            change([
              ...columns,
              { type: 'reference', reference: unused.reference, name: null },
            ])
          }
        >
          Add column
        </AddRowButton>
      )}
    </StepSection>
  );
}
