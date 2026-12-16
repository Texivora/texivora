import {
  columnsAt,
  type FlowReference,
  type FlowStep,
  flowColumn,
} from '@texivora/queries';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useCollections } from '../../-hooks/collections';
import { useQueryEditor } from './editor';

/** A reference as a select's value: a source's column or a summary. */
export function referenceKey(reference: FlowReference) {
  return reference.type === 'summary'
    ? `summary:${reference.index}`
    : `${reference.source}:${reference.column}`;
}

/**
 * Picks one of the columns that reach a step, with its type. A column that
 * no longer reaches it stays shown, named as it was, so the step reads red.
 */
export function ColumnSelect({
  step,
  value,
  onChange,
  label,
}: {
  step: FlowStep;
  value: FlowReference | null;
  onChange: (reference: FlowReference) => void;
  label: string;
}) {
  const editor = useQueryEditor();
  const collections = useCollections();

  if (!editor.flow) {
    return null;
  }

  const flow = editor.flow;
  const choices = columnsAt(flow, collections, step);
  const missing =
    value &&
    !choices.some(
      (choice) => referenceKey(choice.reference) === referenceKey(value),
    );

  return (
    <Select
      value={value ? referenceKey(value) : ''}
      onValueChange={(key) => {
        const choice = choices.find(
          (candidate) => referenceKey(candidate.reference) === key,
        );

        if (choice) {
          onChange(choice.reference);
        }
      }}
    >
      <SelectTrigger size='sm' aria-label={label} className='min-w-0 flex-1'>
        <SelectValue placeholder='Column' />
      </SelectTrigger>
      <SelectContent>
        {missing && value && (
          <SelectItem value={referenceKey(value)} disabled>
            {flowColumn(flow, collections, value)?.name ?? 'A removed column'}
          </SelectItem>
        )}
        {choices.map((choice) => (
          <SelectItem
            key={referenceKey(choice.reference)}
            value={referenceKey(choice.reference)}
          >
            {choice.name}
            <span className='text-xs text-muted-foreground'>{choice.type}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
