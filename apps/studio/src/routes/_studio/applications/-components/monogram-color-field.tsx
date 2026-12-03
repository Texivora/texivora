import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import { cn } from '@texivora/ui/lib/utils';
import { Pipette } from 'lucide-react';
import { useId } from 'react';

const presets = [
  { label: 'Default', value: null },
  { label: 'Navy', value: '#1b2a4a' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Teal', value: '#0f766e' },
  { label: 'Green', value: '#16a34a' },
  { label: 'Yellow', value: '#facc15' },
  { label: 'Orange', value: '#ff9e48' },
  { label: 'Red', value: '#dc2626' },
  { label: 'Purple', value: '#7c3aed' },
];
const defaultValue = 'default';
const swatch = 'size-8 rounded-full border';

export function MonogramColorField({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (color: string | null) => void;
}) {
  const titleId = useId();
  const isCustom = !presets.some((preset) => preset.value === value);

  return (
    <div className='w-full space-y-3'>
      <p id={titleId} className='text-sm font-medium'>
        Background color
      </p>
      <div className='flex flex-wrap gap-3'>
        <RadioGroup
          aria-labelledby={titleId}
          className='contents'
          value={isCustom ? '' : (value ?? defaultValue)}
          onValueChange={(next) =>
            onChange(next === defaultValue ? null : next)
          }
        >
          {presets.map((preset) => (
            <RadioGroupItem
              key={preset.label}
              value={preset.value ?? defaultValue}
              title={preset.label}
              aria-label={preset.label}
              className={cn(
                swatch,
                'data-[state=checked]:outline-2 data-[state=checked]:outline-offset-2 data-[state=checked]:outline-solid data-[state=checked]:outline-foreground',
                { 'bg-accent': !preset.value },
              )}
              style={
                preset.value ? { backgroundColor: preset.value } : undefined
              }
            />
          ))}
        </RadioGroup>
        <Label
          title='Custom color'
          className={cn(
            swatch,
            'relative cursor-pointer justify-center gap-0 bg-background focus-within:ring-2 focus-within:ring-ring',
            { 'outline-2 outline-offset-2 outline-foreground': isCustom },
          )}
        >
          <Pipette aria-hidden='true' className='size-4' />
          <Input
            type='color'
            aria-label='Custom color'
            className='absolute inset-0 size-full cursor-pointer p-0 opacity-0'
            value={value ?? '#ff9e48'}
            onChange={(event) => onChange(event.target.value.toLowerCase())}
          />
        </Label>
      </div>
    </div>
  );
}
