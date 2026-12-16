import {
  columnsAt,
  type FlowGroup,
  type FlowSummaryChoice,
  summaryChoices,
  summaryName,
} from '@texivora/queries';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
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

function summaryKey(choice: FlowSummaryChoice) {
  return `${choice.function}:${choice.column?.source ?? ''}:${choice.column?.column ?? ''}`;
}

/**
 * The columns rows are grouped by and the summaries of each group, which
 * fit their types: sums and averages of numbers only.
 */
export function GroupEditor() {
  const editor = useQueryEditor();
  const collections = useCollections();
  const flow = editor.flow;
  const group = flow?.group;

  if (!flow || !group) {
    return null;
  }

  function change(next: FlowGroup) {
    if (flow) {
      editor.editFlow({ ...flow, group: next });
    }
  }

  const columns = columnsAt(flow, collections, { kind: 'group' });
  const first = columns[0];

  return (
    <>
      <StepSection>
        <StepSectionTitle>Group by</StepSectionTitle>
        {group.by.map((column, index) => (
          <StepRow key={`${column.source}:${column.column}`}>
            <ColumnSelect
              step={{ kind: 'group' }}
              value={column}
              label={`Group by column ${index + 1}`}
              onChange={(reference) => {
                if (reference.type === 'column') {
                  change({
                    ...group,
                    by: group.by.map((other, place) =>
                      place === index ? reference : other,
                    ),
                  });
                }
              }}
            />
            <RemoveRowButton
              aria-label={`Stop grouping by column ${index + 1}`}
              onClick={() =>
                change({
                  ...group,
                  by: group.by.filter((_other, place) => place !== index),
                })
              }
            />
          </StepRow>
        ))}
        {first?.reference.type === 'column' && (
          <AddRowButton
            onClick={() => {
              if (first.reference.type === 'column') {
                change({ ...group, by: [...group.by, first.reference] });
              }
            }}
          >
            Add column
          </AddRowButton>
        )}
      </StepSection>
      <StepSection>
        <StepSectionTitle>Summaries</StepSectionTitle>
        {group.summaries.map((summary, index) => (
          <StepRow
            // biome-ignore lint/suspicious/noArrayIndexKey: a summary is its place in the list.
            key={index}
          >
            <span className='min-w-0 flex-1 truncate text-sm'>
              {summaryName(flow, collections, { ...summary, name: null })}
            </span>
            <Input
              aria-label={`Name of summary ${index + 1}`}
              value={summary.name ?? ''}
              placeholder='Name'
              className='h-8 w-32'
              onChange={(event) =>
                change({
                  ...group,
                  summaries: group.summaries.map((other, place) =>
                    place === index
                      ? { ...other, name: event.currentTarget.value || null }
                      : other,
                  ),
                })
              }
            />
            <RemoveRowButton
              aria-label={`Remove summary ${index + 1}`}
              onClick={() =>
                change({
                  ...group,
                  summaries: group.summaries.filter(
                    (_other, place) => place !== index,
                  ),
                })
              }
            />
          </StepRow>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <AddRowButton>Add summary</AddRowButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='start' className='max-h-72'>
            {summaryChoices(columns).map((choice) => (
              <DropdownMenuItem
                key={summaryKey(choice)}
                className='cursor-pointer'
                onSelect={() =>
                  change({
                    ...group,
                    summaries: [
                      ...group.summaries,
                      {
                        ...choice,
                        name: summaryName(flow, collections, choice),
                      },
                    ],
                  })
                }
              >
                {summaryName(flow, collections, choice)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </StepSection>
    </>
  );
}
