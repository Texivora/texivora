import { type PageNode, propertyGroup } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Lock, LockOpen } from 'lucide-react';
import { useId } from 'react';
import { useSetLock } from '../../-hooks/locks';
import { describeLock, lockedGroups, lockedNames } from '../../-utils/locks';
import { useEditor } from './form/editor';

/**
 * The lock of an element. The workspace's owner chooses what others have to
 * leave as it is, and those see what that is.
 */
export function ElementLock({ node }: { node: PageNode }) {
  const {
    edits,
    locks: { locks, canEdit },
  } = useEditor();
  const all = lockedGroups(edits.source, locks, node.id);

  // An element inside a copy belongs to its component, which has its own locks.
  if (!edits.source.nodes.some(({ id }) => id === node.id)) {
    return null;
  }

  if (canEdit) {
    return <LockChoice elementId={node.id} />;
  }

  if (all.size === 0) {
    return null;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label='Locked'
        >
          <Lock />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        The owner of this workspace locked{' '}
        {describeLock(propertyGroup.options.filter((group) => all.has(group)))}.
      </TooltipContent>
    </Tooltip>
  );
}

function LockChoice({ elementId }: { elementId: string }) {
  const {
    initialPage,
    autosave,
    locks: { locks },
  } = useEditor();
  const { mutate } = useSetLock();
  const id = useId();
  const groups =
    locks.find((lock) => lock.elementId === elementId)?.groups ?? [];
  const isLocked = groups.length > 0;
  const isWhole = groups.length === propertyGroup.options.length;

  async function choose(next: typeof groups) {
    // Only an element that is saved can be locked.
    await autosave.flush();
    mutate({ resourceId: initialPage.id, elementId, groups: next });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant={isLocked ? 'secondary' : 'ghost'}
          aria-label={isLocked ? 'Change lock' : 'Lock element'}
          title={isLocked ? 'Change lock' : 'Lock element'}
          className='cursor-pointer'
        >
          {isLocked ? <Lock /> : <LockOpen />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-64 gap-3 text-sm'>
        <PopoverTitle>Lock for others</PopoverTitle>
        <p className='text-xs text-muted-foreground'>
          Only you can change what you choose, here and in everything inside it.
          Nobody else can delete it either.
        </p>
        <Label htmlFor={id} className='cursor-pointer'>
          <Checkbox
            id={id}
            checked={isWhole || (isLocked && 'indeterminate')}
            onCheckedChange={() =>
              void choose(isWhole ? [] : [...propertyGroup.options])
            }
          />
          Everything
        </Label>
        <div className='grid gap-2.5 pl-6'>
          {propertyGroup.options.map((group) => (
            <Label
              key={group}
              htmlFor={`${id}-${group}`}
              className='cursor-pointer font-normal'
            >
              <Checkbox
                id={`${id}-${group}`}
                checked={groups.includes(group)}
                onCheckedChange={() =>
                  void choose(
                    propertyGroup.options.filter(
                      (item) => groups.includes(item) !== (item === group),
                    ),
                  )
                }
              />
              {lockedNames[group]}
            </Label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
