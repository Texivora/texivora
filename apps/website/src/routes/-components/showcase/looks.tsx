import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';

export const looks = [
  { id: 'kiln', name: 'Kiln', colors: ['#fbf7f1', '#a8481f', '#2b2118'] },
  { id: 'lagoon', name: 'Lagoon', colors: ['#f0f8f7', '#0b7170', '#0f2e33'] },
  {
    id: 'midnight',
    name: 'Midnight',
    colors: ['#14131f', '#f2b84b', '#f4f1fa'],
  },
];

/** Switches the demo page's theme. */
export function LookPicker({
  value,
  onValueChange,
}: {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <RadioGroup
      aria-label='Theme'
      value={value}
      onValueChange={onValueChange}
      className='flex-wrap justify-center gap-2 sm:gap-3'
    >
      {looks.map((look) => (
        <RadioGroupItem
          key={look.id}
          value={look.id}
          className='flex items-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors hover:bg-muted data-[state=checked]:border-primary data-[state=checked]:bg-muted sm:text-sm'
        >
          <span aria-hidden='true' className='flex -space-x-1.5'>
            {look.colors.map((color) => (
              <span
                key={color}
                className='size-4 rounded-full border sm:size-5'
                style={{ background: color }}
              />
            ))}
          </span>
          {look.name}
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );
}
