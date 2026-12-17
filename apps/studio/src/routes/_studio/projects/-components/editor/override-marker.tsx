import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Lock, RotateCcw } from 'lucide-react';
import { createContext, type ReactNode, useContext } from 'react';
import type { OverrideGroup } from '../../-utils/size-overrides';

/** The size class the inspector edits, when it is not the base. */
export type InspectorSizeClass = {
  /** The class in plain words, such as Phone. */
  label: string;
  /** The class it cascades from in plain words, such as Tablet. */
  from: string;
  /** The base class in plain words, such as Desktop. */
  base: string;
  overridden: OverrideGroup[];
  /** Groups the class adapts on its own, without an override. */
  adapted: OverrideGroup[];
  onReset: (group: OverrideGroup) => void;
  /** Keeps the element's own values for a group instead of adapting them. */
  onKeep: (group: OverrideGroup) => void;
};

const SizeClassContext = createContext<InspectorSizeClass | undefined>(
  undefined,
);

export const groupLabels: Record<OverrideGroup, string> = {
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
 * Marks a section whose fields this size class changes: filled when the owner
 * changed them here, with a menu to reset them, and hollow when the class
 * adapts them on its own, with a menu to keep the base values. Shows nothing
 * otherwise.
 */
export function OverrideMarker({ group }: { group: OverrideGroup }) {
  const sizeClass = useContext(SizeClassContext);

  if (!sizeClass) {
    return null;
  }

  if (
    !sizeClass.overridden.includes(group) &&
    sizeClass.adapted.includes(group)
  ) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type='button'
            variant='ghost'
            size='icon-xs'
            aria-label={`${groupLabels[group]} adapted for ${sizeClass.label}`}
            title={`Adapted for ${sizeClass.label}`}
            className='ml-1 cursor-pointer align-middle'
          >
            <span className='size-2 rounded-full border border-primary' />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='start'>
          <DropdownMenuLabel className='text-xs font-normal text-muted-foreground'>
            {groupLabels[group]} adapted for {sizeClass.label} automatically
          </DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => sizeClass.onKeep(group)}>
            <Lock />
            Keep {sizeClass.base} values
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  if (!sizeClass.overridden.includes(group)) {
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
          {sizeClass.adapted.includes(group)
            ? `Reset to automatic`
            : `Reset to ${sizeClass.from}`}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
