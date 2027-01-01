import { CommandGroup, CommandItem } from '@texivora/ui/components/command';
import { Blocks } from 'lucide-react';
import type { useValueSources } from '../../../-hooks/value-sources';

type Offer = ReturnType<typeof useValueSources>[number];

/** The values that plugins give, each of which opens what sets it up. */
export function SourceGroup({
  offers,
  onChoose,
}: {
  offers: readonly Offer[];
  onChoose: (offer: Offer) => void;
}) {
  return (
    offers.length > 0 && (
      <CommandGroup heading='From plugins'>
        {offers.map((offer) => (
          <CommandItem
            key={offer.id}
            value={`From plugins ${offer.label} ${offer.id}`}
            onSelect={() => onChoose(offer)}
          >
            <Blocks />
            {offer.label}…
          </CommandItem>
        ))}
      </CommandGroup>
    )
  );
}
