import { getRouteApi } from '@tanstack/react-router';
import {
  addJoin,
  addStep,
  type FlowJoinChoice,
  type FlowStep,
  type FlowStepKind,
  joinChoices,
  stepTitle,
} from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { cn } from '@texivora/ui/lib/utils';
import { Plus } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useCollections } from '../../-hooks/collections';
import { useQueryEditor } from './editor';

const queryRoute = getRouteApi('/_studio/projects/$projectId/data/query');

/** Where a join added after a step goes: after it, or first. */
function joinIndex(after: FlowStep) {
  return after.kind === 'join' ? after.index + 1 : 0;
}

/**
 * Adds a step after another and selects it, so it can be filled in. A join
 * is added along the link chosen.
 */
export function useAddStep(after: FlowStep) {
  const editor = useQueryEditor();
  const collections = useCollections();
  const navigate = queryRoute.useNavigate();

  function select(step: string) {
    void navigate({ search: (previous) => ({ ...previous, step }) });
  }

  return {
    choices: editor.flow
      ? joinChoices(editor.flow, collections, joinIndex(after))
      : [],
    add(kind: Exclude<FlowStepKind, 'source' | 'join'>) {
      if (editor.flow) {
        editor.editFlow(addStep(editor.flow, collections, kind));
        select(kind);
      }
    },
    join(choice: FlowJoinChoice) {
      if (editor.flow) {
        const index = joinIndex(after);

        editor.editFlow(addJoin(editor.flow, collections, choice, index));
        select(`join-${index}`);
      }
    },
  };
}

/** The choices of a join: one for each link it can follow. */
export function JoinChoiceItems({ after }: { after: FlowStep }) {
  const { choices, join } = useAddStep(after);

  return choices.map((choice) => (
    <DropdownMenuItem
      key={`${choice.to}-${choice.field}-${choice.direction}`}
      className='cursor-pointer'
      onSelect={() => join(choice)}
    >
      {choice.name}
    </DropdownMenuItem>
  ));
}

/** A menu of the steps that fit after a step, joins by their links. */
export function AddStepMenu({
  after,
  kinds,
  children,
}: {
  after: FlowStep;
  kinds: FlowStepKind[];
  children: ReactNode;
}) {
  const { add } = useAddStep(after);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align='center'>
        {kinds.map((kind) => {
          if (kind === 'source') {
            return null;
          }

          if (kind === 'join') {
            return (
              <DropdownMenuSub key={kind}>
                <DropdownMenuSubTrigger className='cursor-pointer'>
                  Join
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <JoinChoiceItems after={after} />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            );
          }

          return (
            <DropdownMenuItem
              key={kind}
              className='cursor-pointer'
              onSelect={() => add(kind)}
            >
              {stepTitle({ kind })}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The + on a connection, offering the steps that fit there. */
export function InsertStepButton({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      size='icon-xs'
      variant='outline'
      aria-label='Add a step here'
      className={cn(
        'size-5 cursor-pointer rounded-full bg-background',
        className,
      )}
      {...props}
    >
      <Plus className='size-3' />
    </Button>
  );
}
