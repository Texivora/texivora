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
import { UserRoundCheck, UserRoundX } from 'lucide-react';
import { useId } from 'react';
import { isSameRule } from './rules';
import { reasonOf, useRoles } from './use-roles';
import { useRuleChange, useRules } from './use-rules';

/** A page or an element, and the action that shows it. */
type Shown = { projectId: string; target: string[]; action: string };

function isHiddenFrom(
  rules: ReturnType<typeof useRules>,
  { target, action }: Shown,
  role: string,
) {
  return rules.some((rule) => isSameRule(rule, { role, target, action }));
}

/** Whether any role can't see it. */
function useIsHidden({ projectId, target, action }: Shown) {
  return useRules(projectId).some(
    (rule) =>
      rule.role !== null &&
      isSameRule(rule, { role: rule.role, target, action }),
  );
}

/** A checkbox for each role that people in the project can have. */
function HiddenFrom({
  onBeforeChange,
  ...shown
}: Shown & { onBeforeChange?: () => Promise<void> }) {
  const { projectId, target, action } = shown;
  const id = useId();
  const { data: roles = [] } = useRoles(projectId);
  const rules = useRules(projectId);
  const change = useRuleChange(projectId);

  return (
    <>
      <div className='grid gap-2.5'>
        {roles.map((role) => (
          <Label
            key={role.id}
            htmlFor={`${id}-${role.id}`}
            className='cursor-pointer font-normal'
          >
            <Checkbox
              id={`${id}-${role.id}`}
              checked={isHiddenFrom(rules, shown, role.id)}
              onCheckedChange={(checked) =>
                change.mutate({
                  role: role.id,
                  target,
                  action,
                  parts: checked === true ? [] : undefined,
                  ...(onBeforeChange && { prepare: onBeforeChange }),
                })
              }
            />
            {role.name}
          </Label>
        ))}
      </div>
      {change.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(change.error)}</AlertDescription>
        </Alert>
      )}
    </>
  );
}

/** Chooses which roles can't see an element. */
export function ElementAccess({
  projectId,
  target,
  viewAction,
  onBeforeChange,
}: {
  projectId: string;
  target: string[];
  viewAction: string | null;
  onBeforeChange: () => Promise<void>;
}) {
  return (
    viewAction && (
      <ElementRoles
        projectId={projectId}
        target={target}
        action={viewAction}
        onBeforeChange={onBeforeChange}
      />
    )
  );
}

function ElementRoles({
  onBeforeChange,
  ...shown
}: Shown & { onBeforeChange: () => Promise<void> }) {
  const isHidden = useIsHidden(shown);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant={isHidden ? 'secondary' : 'ghost'}
          aria-label='Choose who sees this'
          title='Choose who sees this'
          className='cursor-pointer'
        >
          {isHidden ? <UserRoundX /> : <UserRoundCheck />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-64 gap-3 text-sm'>
        <PopoverTitle>Hide in Studio from</PopoverTitle>
        <HiddenFrom {...shown} onBeforeChange={onBeforeChange} />
        <p className='text-xs text-muted-foreground'>
          People with these roles, and their agents, don't see this or what is
          inside it, and it stays when they save. Once the site is published,
          everyone can see it.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** Shows in the layers that some role can't see an element. */
export function AccessMark({
  projectId,
  target,
  viewAction,
}: {
  projectId: string;
  target: string[];
  viewAction: string | null;
}) {
  return (
    viewAction && (
      <HiddenMark projectId={projectId} target={target} action={viewAction} />
    )
  );
}

function HiddenMark(shown: Shown) {
  return (
    useIsHidden(shown) && (
      <UserRoundX
        aria-label='Hidden from a role'
        className='mr-1 size-3.5 shrink-0'
      />
    )
  );
}

type Page = { projectId: string; pageId: string; viewAction: string };

/** Shows in the list of pages that some role can't see one. */
export function PageMark({ projectId, pageId, viewAction }: Page) {
  return (
    <HiddenMark projectId={projectId} target={[pageId]} action={viewAction} />
  );
}

/** Chooses which roles can't see a page. */
export function PageAccess({ projectId, pageId, viewAction }: Page) {
  const id = useId();

  return (
    <section aria-labelledby={id} className='space-y-3 p-4'>
      <h3 id={id} className='text-xs font-semibold'>
        Hide in Studio from
      </h3>
      <HiddenFrom projectId={projectId} target={[pageId]} action={viewAction} />
      <p className='text-xs text-muted-foreground'>
        People with these roles, and their agents, can't open this page or see
        its name. Once the site is published, everyone can visit it.
      </p>
    </section>
  );
}
