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
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import { useReactFlow } from '@xyflow/react';
import {
  Columns3,
  Filter,
  GitMerge,
  ListFilter,
  ListOrdered,
  ListStart,
  type LucideIcon,
  Plus,
  Sigma,
} from 'lucide-react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import {
  type ComponentProps,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react';
import { useCollections } from '../../-hooks/collections';
import { useQueryView } from '../../-hooks/query-view';
import { useQueryEditor } from './editor';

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
  const view = useQueryView();

  function select(step: string) {
    view.change({ step });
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

/** Clockwise ordering is shared by pointer targets and keyboard navigation. */
const icons: Record<Exclude<FlowStepKind, 'source'>, LucideIcon> = {
  join: GitMerge,
  filter: Filter,
  group: Sigma,
  groupFilter: ListFilter,
  sort: ListOrdered,
  columns: Columns3,
  limit: ListStart,
};
const circle: Variants = {
  open: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.1,
      when: 'beforeChildren',
      staggerChildren: 0.035,
    },
  },
  closed: {
    opacity: 0,
    scale: 0.9,
    transition: {
      duration: 0.1,
      when: 'afterChildren',
      staggerChildren: 0.035,
      staggerDirection: -1,
    },
  },
};
const choiceMotion: Variants = {
  open: { opacity: 1, scale: 1, transition: { duration: 0.16 } },
  closed: { opacity: 0, scale: 0.1, transition: { duration: 0.16 } },
};
const instant: Variants = {
  open: { opacity: 1, scale: 1, transition: { duration: 0 } },
  closed: { opacity: 0, scale: 1, transition: { duration: 0 } },
};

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
  const { add, choices, join } = useAddStep(after);
  const reducedMotion = useReducedMotion();
  const titleId = useId();
  const relationshipTitleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const { getViewport, setViewport } = useReactFlow();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [joining, setJoining] = useState(false);
  const [available, setAvailable] = useState(kinds);
  const [links, setLinks] = useState(choices);
  const options = available.filter(
    (kind): kind is Exclude<FlowStepKind, 'source'> => kind !== 'source',
  );

  function close() {
    setJoining(false);
    setExpanded(false);

    if (reducedMotion) {
      setOpen(false);
    }
  }

  // Keep an exhausted plus alive until its open chooser finishes closing.
  if (kinds.length === 0 && !open) {
    return null;
  }

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const right = trigger.current?.getBoundingClientRect().right ?? 0;
          const overflow = Math.max(
            0,
            right + 12 + 224 + 16 - window.innerWidth,
          );

          if (overflow > 0) {
            const viewport = getViewport();
            void setViewport(
              { ...viewport, x: viewport.x - overflow },
              { duration: reducedMotion ? 0 : 200 },
            );
          }

          setAvailable(kinds);
          setLinks(choices);
          setOpen(true);
          setExpanded(true);
        } else {
          close();
        }
      }}
    >
      <DropdownMenuTrigger ref={trigger} asChild>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        asChild
        side='right'
        align='center'
        sideOffset={12}
        avoidCollisions={false}
        updatePositionStrategy='always'
        aria-label='Choose a query step'
        aria-labelledby={titleId}
        className='nodrag nopan nowheel size-56 min-w-0 overflow-visible rounded-full p-0 data-[state=closed]:animate-none data-[state=open]:animate-none'
      >
        <motion.div
          initial={reducedMotion ? false : 'closed'}
          animate={expanded ? 'open' : 'closed'}
          variants={reducedMotion ? instant : circle}
          onAnimationComplete={(state) => {
            if (state === 'closed' && !expanded) {
              setOpen(false);
            }
          }}
        >
          <span id={titleId} className='sr-only'>
            Choose a query step
          </span>
          <span
            aria-hidden
            className='pointer-events-none absolute inset-0 grid place-items-center text-xs text-muted-foreground'
          >
            Add step
          </span>
          <svg
            aria-hidden
            className='pointer-events-none absolute inset-0 size-full -rotate-90'
            viewBox='0 0 224 224'
          >
            <motion.circle
              data-query-step-ring
              cx='112'
              cy='112'
              r='96'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              className='text-primary/30'
              initial={reducedMotion ? false : { pathLength: 0 }}
              animate={{ pathLength: expanded ? 1 : 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.32 }}
            />
          </svg>
          {options.map((kind, index) => {
            const Icon = icons[kind];
            const angle = (index * Math.PI * 2) / options.length - Math.PI / 2;
            const label = kind === 'join' ? 'Join' : stepTitle({ kind });
            const position = {
              left: 112 + Math.cos(angle) * 76 - 18,
              top: 112 + Math.sin(angle) * 76 - 18,
            };
            const itemClass =
              'grid size-9 cursor-pointer place-items-center rounded-full border bg-card p-0 shadow-xs data-[disabled]:opacity-100 [&>svg:last-child]:ml-0';

            return (
              <motion.div
                key={kind}
                className='absolute'
                style={position}
                variants={reducedMotion ? instant : choiceMotion}
              >
                {kind === 'join' ? (
                  <DropdownMenuSub
                    open={joining && expanded}
                    onOpenChange={setJoining}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuSubTrigger
                          disabled={!expanded}
                          className={cn(itemClass, '[&>svg:last-child]:hidden')}
                          aria-label={label}
                        >
                          <Icon className='size-4' />
                          <span className='sr-only'>{label}</span>
                        </DropdownMenuSubTrigger>
                      </TooltipTrigger>
                      <TooltipContent side='top' onEscapeKeyDown={close}>
                        {label}
                      </TooltipContent>
                    </Tooltip>
                    <DropdownMenuSubContent
                      aria-label='Choose a relationship'
                      aria-labelledby={relationshipTitleId}
                    >
                      <DropdownMenuLabel id={relationshipTitleId}>
                        Choose a relationship
                      </DropdownMenuLabel>
                      {links.map((link) => (
                        <DropdownMenuItem
                          key={`${link.to}-${link.field}-${link.direction}`}
                          onSelect={(event) => {
                            event.preventDefault();
                            close();
                            join(link);
                          }}
                        >
                          {link.name}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuItem
                        disabled={!expanded}
                        className={itemClass}
                        aria-label={label}
                        onSelect={(event) => {
                          event.preventDefault();
                          close();
                          add(kind);
                        }}
                      >
                        <Icon className='size-4' />
                        <span className='sr-only'>{label}</span>
                      </DropdownMenuItem>
                    </TooltipTrigger>
                    <TooltipContent side='top' onEscapeKeyDown={close}>
                      {label}
                    </TooltipContent>
                  </Tooltip>
                )}
              </motion.div>
            );
          })}
        </motion.div>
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
