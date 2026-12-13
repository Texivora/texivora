import type { AddablePartKind } from '@texivora/kernel';
import { RadioGroupItem } from '@texivora/ui/components/radio-group';
import { partDetails } from '../../-utils/parts';

/** One kind of part in the Add to project choice. */
export function PartChoice({
  kind,
  label,
  description,
}: {
  kind: AddablePartKind;
  label: string;
  description: string;
}) {
  const Icon = partDetails[kind].icon;

  return (
    <RadioGroupItem
      value={kind}
      aria-label={label}
      className='flex w-full items-start gap-3 rounded-md border p-3 text-left hover:bg-accent/50 data-[state=checked]:border-primary data-[state=checked]:bg-accent'
    >
      <Icon className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
      <span className='space-y-0.5'>
        <span className='block text-sm font-medium'>{label}</span>
        <span className='block text-xs text-muted-foreground'>
          {description}
        </span>
      </span>
    </RadioGroupItem>
  );
}
