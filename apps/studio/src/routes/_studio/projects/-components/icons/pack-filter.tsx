import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { InputGroupButton } from '@texivora/ui/components/input-group';
import { ListFilter } from 'lucide-react';
import type { InstalledPack } from '../../-utils/icons';

/** Chooses which packs the icons are from. None chosen means all of them. */
export function PackFilter({
  packs,
  chosen,
  onChange,
}: {
  packs: readonly InstalledPack[];
  /** The IDs of the packs. */
  chosen: readonly string[];
  onChange: (chosen: string[]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <InputGroupButton
          size='icon-xs'
          variant={chosen.length > 0 ? 'default' : 'ghost'}
          title='Choose packs'
          aria-label={
            chosen.length > 0
              ? `Choose packs, ${chosen.length} chosen`
              : 'Choose packs'
          }
          className='cursor-pointer'
        >
          <ListFilter />
        </InputGroupButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='max-h-80 w-56'>
        <DropdownMenuLabel>Show icons from</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          className='cursor-pointer'
          checked={chosen.length === 0}
          onCheckedChange={() => onChange([])}
          onSelect={(event) => event.preventDefault()}
        >
          All packs
        </DropdownMenuCheckboxItem>
        {packs.map(({ id, name, names }) => (
          <DropdownMenuCheckboxItem
            key={id}
            className='cursor-pointer'
            checked={chosen.includes(id)}
            onCheckedChange={(isChosen) =>
              onChange(
                isChosen
                  ? [...chosen, id]
                  : chosen.filter((other) => other !== id),
              )
            }
            onSelect={(event) => event.preventDefault()}
          >
            <span className='min-w-0 truncate'>{name}</span>
            <span className='ml-auto text-xs text-muted-foreground tabular-nums'>
              {names.length.toLocaleString()}
            </span>
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
