import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Lock, LockOpen } from 'lucide-react';
import { useId } from 'react';
import { isSameRule } from './rules';
import { reasonOf } from './use-roles';
import { useRuleChange, useRules } from './use-rules';

type Target = { projectId: string; target: string[]; action: string };

/** The rule that is about everyone but the owner, which is a lock. */
function useLock({ projectId, target, action }: Target) {
  const lock = { role: null, target, action };

  return {
    lock,
    rule: useRules(projectId).find((rule) => isSameRule(rule, lock)),
  };
}

/** Chooses what others have to leave as it is. */
export function ElementLock({
  elementParts,
  onBeforeChange,
  ...about
}: Target & {
  elementParts: { name: string; label: string }[];
  onBeforeChange: () => Promise<void>;
}) {
  const id = useId();
  const { lock, rule } = useLock(about);
  const change = useRuleChange(about.projectId);
  const names = elementParts.map(({ name }) => name);
  const isWhole = rule?.parts.length === 0;
  const locked = isWhole ? names : (rule?.parts ?? []);
  const title = rule ? 'Change lock' : 'Lock element';

  function choose(next: string[]) {
    change.mutate({
      ...lock,
      parts: next.length === 0 ? undefined : next,
      prepare: onBeforeChange,
    });
  }

  return (
    <Popover onOpenChange={() => change.reset()}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant={rule ? 'secondary' : 'ghost'}
          aria-label={title}
          title={title}
          className='cursor-pointer'
        >
          {rule ? <Lock /> : <LockOpen />}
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
            checked={isWhole || (rule !== undefined && 'indeterminate')}
            onCheckedChange={() =>
              change.mutate({
                ...lock,
                parts: isWhole ? undefined : [],
                prepare: onBeforeChange,
              })
            }
          />
          Everything
        </Label>
        <div className='grid gap-2.5 pl-6'>
          {elementParts.map(({ name, label }) => (
            <Label
              key={name}
              htmlFor={`${id}-${name}`}
              className='cursor-pointer font-normal'
            >
              <Checkbox
                id={`${id}-${name}`}
                checked={locked.includes(name)}
                onCheckedChange={() =>
                  choose(
                    names.filter(
                      (item) => locked.includes(item) !== (item === name),
                    ),
                  )
                }
              />
              {label}
            </Label>
          ))}
        </div>
        {change.isError && (
          <Alert variant='destructive'>
            <AlertDescription>{reasonOf(change.error)}</AlertDescription>
          </Alert>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Shows in the layers that others can't change an element. */
export function LockMark(about: Target) {
  const { rule } = useLock(about);

  return (
    rule && <Lock aria-label='Locked' className='mr-1 size-3.5 shrink-0' />
  );
}
