import type { PageSize } from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { displayNumber } from '../../-utils/layers';

const modes = [
  { value: 'fixed', label: 'px' },
  { value: 'relative', label: '%' },
  { value: 'fill', label: 'Fill' },
  { value: 'hug', label: 'Hug' },
] as const;

/** A size in logical pixels or a percentage of the parent, or fill or hug. */
export function SizeInput({
  label,
  value,
  measure,
  onChange,
}: {
  label: string;
  value: PageSize;
  /** The rendered size, used when switching to a mode that needs a number. */
  measure: () => number;
  onChange: (value: PageSize) => void;
}) {
  const number =
    value.mode === 'fixed'
      ? value.value
      : value.mode === 'relative'
        ? value.percent
        : undefined;

  return (
    <div className='flex min-w-0 items-center rounded-md bg-muted/60'>
      <Input
        aria-label={label}
        type='number'
        min={0.01}
        max={value.mode === 'relative' ? 1000 : 100000}
        step='any'
        value={number === undefined ? '' : displayNumber(number)}
        placeholder={value.mode === 'fill' ? 'Fill' : 'Hug'}
        disabled={number === undefined}
        className='h-8 min-w-0 border-0 bg-transparent px-2 text-xs shadow-none'
        onChange={(event) => {
          const next = event.target.valueAsNumber;

          if (!Number.isFinite(next) || next <= 0) {
            return;
          }

          if (value.mode === 'fixed' && next <= 100000) {
            onChange({ ...value, value: next });
          } else if (value.mode === 'relative' && next <= 1000) {
            onChange({ ...value, percent: next });
          }
        }}
      />
      <Select
        value={value.mode}
        onValueChange={(mode) => {
          if (mode === 'fixed') {
            onChange({ mode, value: Math.max(1, Math.round(measure())) });
          } else if (mode === 'relative') {
            onChange({ mode, percent: 100 });
          } else if (mode === 'fill' || mode === 'hug') {
            onChange({ mode });
          }
        }}
      >
        <SelectTrigger
          aria-label={`${label} unit`}
          className='h-8 w-16 shrink-0 cursor-pointer border-0 bg-transparent px-1 text-xs shadow-none'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {modes.map((mode) => (
            <SelectItem
              key={mode.value}
              value={mode.value}
              className='cursor-pointer'
            >
              {mode.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** A spacing value in logical pixels. */
export function SpacingInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <Input
      aria-label={label}
      type='number'
      min={0}
      max={10000}
      step='any'
      value={value}
      className='h-8 bg-muted/60 text-xs'
      onChange={(event) => {
        const next = event.target.valueAsNumber;

        if (Number.isFinite(next) && next >= 0 && next <= 10000) {
          onChange(next);
        }
      }}
    />
  );
}
