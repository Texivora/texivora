import type { PageSize } from '@texivora/kernel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { displayNumber } from '../../-utils/layers';
import { inputNumber } from '../../-utils/number-input';
import { NumberInput } from './number-input';

const modes = [
  { value: 'fixed', label: 'px' },
  { value: 'relative', label: '%' },
  { value: 'fill', label: 'Fill' },
  { value: 'hug', label: 'Hug' },
] as const;

/**
 * A size in logical pixels or a percentage of the parent, or fill or hug.
 * `offered` limits the modes to those that mean something where the element
 * is; the current mode always stays listed.
 */
export function SizeInput({
  label,
  value,
  offered,
  measure,
  onChange,
}: {
  label: string;
  value: PageSize;
  offered?: readonly PageSize['mode'][];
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
      <NumberInput
        aria-label={label}
        min={0.01}
        max={value.mode === 'relative' ? 1000 : 100000}
        value={number === undefined ? '' : displayNumber(number)}
        placeholder={value.mode === 'fill' ? 'Fill' : 'Hug'}
        disabled={number === undefined}
        className='min-w-0 border-0 bg-transparent px-2 shadow-none'
        onChange={(event) => {
          const next = inputNumber(event.currentTarget);

          if (next !== undefined) {
            if (value.mode === 'fixed') {
              onChange({ ...value, value: next });
            } else if (value.mode === 'relative') {
              onChange({ ...value, percent: next });
            }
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
          {modes
            .filter(
              (mode) =>
                !offered ||
                offered.includes(mode.value) ||
                mode.value === value.mode,
            )
            .map((mode) => (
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
    <NumberInput
      aria-label={label}
      max={10000}
      value={value}
      onChange={(event) => {
        const next = inputNumber(event.currentTarget);

        if (next !== undefined) {
          onChange(next);
        }
      }}
    />
  );
}
