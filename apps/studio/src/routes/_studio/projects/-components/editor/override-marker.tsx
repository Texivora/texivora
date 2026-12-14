import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { RotateCcw } from 'lucide-react';
import { createContext, type ReactNode, useContext } from 'react';
import type { OverrideGroup } from '../../-utils/size-overrides';

/** The size class the inspector edits, when it is not the base. */
export type InspectorSizeClass = {
  /** The class in plain words, such as Phone. */
  label: string;
  /** The class it cascades from in plain words, such as Tablet. */
  from: string;
  overridden: OverrideGroup[];
  onReset: (group: OverrideGroup) => void;
};

const SizeClassContext = createContext<InspectorSizeClass | undefined>(
  undefined,
);

const groupLabels: Record<OverrideGroup, string> = {
  size: 'Size',
  position: 'Position',
  layout: 'Layout',
  appearance: 'Appearance',
};

/** Lets the inspector's markers know which size class its fields write. */
export function InspectorSizeClassProvider({
  value,
  children,
}: {
  value: InspectorSizeClass | undefined;
  children: ReactNode;
}) {
  return <SizeClassContext value={value}>{children}</SizeClassContext>;
}

/**
 * Marks a section whose fields this size class changes, with a menu to reset
 * them to the class it cascades from. Shows nothing otherwise.
 */
export function OverrideMarker({ group }: { group: OverrideGroup }) {
  const sizeClass = useContext(SizeClassContext);

  if (!sizeClass?.overridden.includes(group)) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          aria-label={`${groupLabels[group]} changed on ${sizeClass.label}`}
          title={`Changed on ${sizeClass.label}`}
          className='ml-1 cursor-pointer align-middle'
        >
          <span className='size-2 rounded-full bg-primary' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start'>
        <DropdownMenuLabel className='text-xs font-normal text-muted-foreground'>
          {groupLabels[group]} changed on {sizeClass.label}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => sizeClass.onReset(group)}>
          <RotateCcw />
          Reset to {sizeClass.from}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
