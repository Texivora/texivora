import { type PageLength, pageLength } from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';

export function LengthInput({
  label,
  value,
  onChange,
  positive = false,
}: {
  label: string;
  value: PageLength;
  onChange: (value: PageLength) => void;
  positive?: boolean;
}) {
  return (
    <div className='flex min-w-0 items-center rounded-md bg-muted/60'>
      <Input
        aria-label={label}
        type='number'
        min={positive ? 0.01 : 0}
        max={10000}
        step='any'
        value={value.value}
        className='h-8 min-w-0 border-0 bg-transparent px-2 text-xs shadow-none'
        onChange={(event) => {
          const number = event.target.valueAsNumber;

          if (
            Number.isFinite(number) &&
            number >= (positive ? 0.01 : 0) &&
            number <= 10000
          ) {
            onChange({ ...value, value: number });
          }
        }}
      />
      <Select
        value={value.unit}
        onValueChange={(unit) => {
          const parsed = pageLength.shape.unit.safeParse(unit);

          if (parsed.success) {
            onChange({ ...value, unit: parsed.data });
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
          {pageLength.shape.unit.options.map((unit) => (
            <SelectItem key={unit} value={unit} className='cursor-pointer'>
              {unit}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
