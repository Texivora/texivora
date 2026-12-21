import type { CollectionField } from '@texivora/kernel';
import { type ColumnType, type FlowValue } from '@texivora/queries';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useState } from 'react';

const parameterName = /^:([A-Za-z_][A-Za-z0-9_]*)$/;

/** A value as it is typed: `:name` for a parameter, yes or no, or text. */
export function valueText(value: FlowValue | null) {
  if (!value) {
    return '';
  }

  if (value.type === 'parameter') {
    return `:${value.name}`;
  }

  if (value.type === 'today') {
    return 'today';
  }

  if (typeof value.value === 'boolean') {
    return value.value ? 'yes' : 'no';
  }

  return value.value === null ? '' : String(value.value);
}

/**
 * What typed text stands for, read as the column's type. A date can be
 * `today`, which uses the UTC date when the query runs.
 */
export function readValue(text: string, type: ColumnType): FlowValue | null {
  const trimmed = text.trim();
  const parameter = parameterName.exec(trimmed)?.[1];

  if (trimmed === '') {
    return null;
  }

  if (parameter) {
    return { type: 'parameter', name: parameter };
  }

  if (trimmed.toLowerCase() === 'today') {
    if (type === 'date') {
      return { type: 'today' };
    }

    if (type === 'datetime') {
      return null;
    }
  }

  if (type === 'number') {
    const number = Number(trimmed);

    return {
      type: 'value',
      value: Number.isFinite(number) ? number : trimmed,
    };
  }

  if (type === 'boolean') {
    return { type: 'value', value: trimmed === 'yes' };
  }

  return { type: 'value', value: trimmed };
}

/** The values a column offers to pick from, if it has a fixed few. */
function optionsFor(type: ColumnType, field: CollectionField | null) {
  if (field?.type === 'choice') {
    return field.options;
  }

  if (type === 'boolean') {
    return ['yes', 'no'];
  }

  return null;
}

/**
 * A condition's value: a choice field's own options, yes or no, or typed,
 * where `:name` makes it a parameter.
 */
export function ValueInput({
  type,
  field,
  value,
  onChange,
  label,
}: {
  type: ColumnType;
  field: CollectionField | null;
  value: FlowValue | null;
  onChange: (value: FlowValue | null) => void;
  label: string;
}) {
  // The text as typed, which `value` is read from. A value changed from
  // outside, such as when the condition before this one is removed and
  // this row shows the next, replaces it.
  const [draft, setDraft] = useState(() => ({ text: valueText(value), value }));
  const options = optionsFor(type, field);

  if (draft.value !== value) {
    setDraft({ text: valueText(value), value });
  }

  if (options) {
    return (
      <Select
        value={valueText(value)}
        onValueChange={(next) => onChange(readValue(next, type))}
      >
        <SelectTrigger size='sm' aria-label={label} className='min-w-0 flex-1'>
          <SelectValue placeholder='Value' />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Input
      aria-label={label}
      value={draft.text}
      placeholder={
        type === 'date' ? 'YYYY-MM-DD, today or :name' : 'Value or :name'
      }
      className='h-8 min-w-0 flex-1'
      onChange={(event) => {
        const text = event.currentTarget.value;
        const next = readValue(text, type);

        setDraft({ text, value: next });
        onChange(next);
      }}
    />
  );
}
