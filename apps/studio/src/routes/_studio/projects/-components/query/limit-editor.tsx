import { type FlowLimit, isOneRow } from '@texivora/queries';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import { Switch } from '@texivora/ui/components/switch';
import { useState } from 'react';
import { useQueryEditor } from './editor';
import { StepRow, StepSection } from './step-fields';
import { readValue, valueText } from './value-input';

/** A count typed in: a number of rows or `:name`. */
function CountInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: FlowLimit['count'] | null;
  onChange: (value: FlowLimit['count'] | null) => void;
  placeholder: string;
}) {
  const [text, setText] = useState(() => valueText(value));

  return (
    <Input
      id={id}
      value={text}
      inputMode='numeric'
      placeholder={placeholder}
      className='h-8 w-32'
      onChange={(event) => {
        setText(event.currentTarget.value);
        onChange(readValue(event.currentTarget.value, 'number'));
      }}
    />
  );
}

/**
 * At most a number of rows, after skipping some, or First row, which makes
 * the result one record.
 */
export function LimitEditor() {
  const editor = useQueryEditor();
  const flow = editor.flow;
  const limit = flow?.limit;

  if (!flow || !limit) {
    return null;
  }

  function change(next: FlowLimit) {
    if (flow) {
      editor.editFlow({ ...flow, limit: next });
    }
  }

  const one = isOneRow(flow);

  return (
    <StepSection>
      <StepRow className='gap-2'>
        <Switch
          id='query-first-row'
          checked={one}
          onCheckedChange={(checked) =>
            change({
              ...limit,
              count: { type: 'value', value: checked ? 1 : 10 },
            })
          }
        />
        <Label htmlFor='query-first-row'>First row only</Label>
      </StepRow>
      {!one && (
        <StepRow className='gap-2'>
          <Label htmlFor='query-row-count' className='w-20'>
            At most
          </Label>
          <CountInput
            key='count'
            id='query-row-count'
            value={limit.count}
            placeholder='10 or :name'
            onChange={(count) =>
              change({ ...limit, count: count ?? { type: 'value', value: 10 } })
            }
          />
        </StepRow>
      )}
      <StepRow className='gap-2'>
        <Label htmlFor='query-row-skip' className='w-20'>
          Skipping
        </Label>
        <CountInput
          id='query-row-skip'
          value={limit.skip}
          placeholder='0 or :name'
          onChange={(skip) => change({ ...limit, skip })}
        />
      </StepRow>
    </StepSection>
  );
}
