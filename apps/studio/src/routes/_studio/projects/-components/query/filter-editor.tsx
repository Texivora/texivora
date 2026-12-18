import {
  columnsAt,
  type FlowCondition,
  type FlowFilter,
  type FlowOperator,
  flowColumn,
  operatorsFor,
  operatorWords,
} from '@texivora/queries';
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
import { ValueInput } from './value-input';

type FilterKind = 'filter' | 'groupFilter';

/** One condition: a column, how it compares, and with what. */
function ConditionRow({
  kind,
  condition,
  number,
  onChange,
  onRemove,
}: {
  kind: FilterKind;
  condition: FlowCondition;
  number: number;
  onChange: (condition: FlowCondition) => void;
  onRemove: () => void;
}) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const column = editor.flow
    ? flowColumn(editor.flow, collections, condition.reference)
    : null;
  const type = column?.type ?? 'unknown';
  const needsValue =
    condition.operator !== 'empty' && condition.operator !== 'filled';

  return (
    <StepRow className='flex-wrap'>
      <ColumnSelect
        step={{ kind }}
        value={condition.reference}
        label={`Column of condition ${number}`}
        onChange={(reference) => {
          const next = editor.flow
            ? flowColumn(editor.flow, collections, reference)
            : null;
          const operators = operatorsFor(next?.type ?? 'unknown');

          onChange({
            reference,
            operator: operators.includes(condition.operator)
              ? condition.operator
              : (operators[0] ?? '='),
            value: null,
          });
        }}
      />
      <Select
        value={condition.operator}
        onValueChange={(operator) =>
          onChange({ ...condition, operator: operator as FlowOperator })
        }
      >
        <SelectTrigger
          size='sm'
          aria-label={`Comparison of condition ${number}`}
          className='w-36'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {operatorsFor(type).map((operator) => (
            <SelectItem key={operator} value={operator}>
              {operatorWords(operator, type)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {needsValue && (
        <ValueInput
          key={referenceKey(condition.reference)}
          type={type}
          field={column?.field ?? null}
          value={condition.value}
          label={`Value of condition ${number}`}
          onChange={(value) => onChange({ ...condition, value })}
        />
      )}
      <RemoveRowButton
        aria-label={`Remove condition ${number}`}
        onClick={onRemove}
      />
    </StepRow>
  );
}

/**
 * A filter's conditions, on the columns that reach it: every column before
 * a group, or after one its columns and summaries.
 */
export function FilterEditor({ kind }: { kind: FilterKind }) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const flow = editor.flow;
  const filter = flow?.[kind];

  if (!flow || !filter) {
    return null;
  }

  function change(next: FlowFilter) {
    if (flow) {
      editor.editFlow({ ...flow, [kind]: next });
    }
  }

  const first = columnsAt(flow, collections, { kind })[0];

  return (
    <StepSection>
      <StepRow>
        <StepSectionTitle>Rows where</StepSectionTitle>
        <Select
          value={filter.match}
          onValueChange={(match) =>
            change({ ...filter, match: match as FlowFilter['match'] })
          }
        >
          <SelectTrigger size='sm' aria-label='Which conditions must hold'>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>all hold</SelectItem>
            <SelectItem value='any'>any holds</SelectItem>
          </SelectContent>
        </Select>
      </StepRow>
      {filter.conditions.map((condition, index) => (
        <ConditionRow
          // biome-ignore lint/suspicious/noArrayIndexKey: a condition is its place in the list.
          key={index}
          kind={kind}
          condition={condition}
          number={index + 1}
          onChange={(next) =>
            change({
              ...filter,
              conditions: filter.conditions.map((other, place) =>
                place === index ? next : other,
              ),
            })
          }
          onRemove={() =>
            change({
              ...filter,
              conditions: filter.conditions.filter(
                (_other, place) => place !== index,
              ),
            })
          }
        />
      ))}
      {first && (
        <AddRowButton
          onClick={() =>
            change({
              ...filter,
              conditions: [
                ...filter.conditions,
                {
                  reference: first.reference,
                  operator: operatorsFor(first.type)[0] ?? '=',
                  value: null,
                },
              ],
            })
          }
        >
          Add condition
        </AddRowButton>
      )}
    </StepSection>
  );
}
