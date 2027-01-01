import { CommandGroup, CommandItem } from '@texivora/ui/components/command';
import { Blocks } from 'lucide-react';
import { useValueSources } from '../../../-hooks/value-sources';

/** The values that plugins give, for a list of values to choose from. */
export function PluginValues({
  onChoose,
}: {
  onChoose: (offer: ReturnType<typeof useValueSources>[number]) => void;
}) {
  const sources = useValueSources();

  return (
    sources.length > 0 && (
      <CommandGroup heading='From plugins'>
        {sources.map((offer) => (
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
