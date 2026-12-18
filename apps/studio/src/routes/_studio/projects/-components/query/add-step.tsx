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
/** The chooser's width, its ring's edges and the space between segments. */
const size = 160;
const center = size / 2;
const outer = 78;
const inner = 42;
const gap = 1.5;

function point(radius: number, angle: number) {
  return `${center + Math.cos(angle) * radius} ${center + Math.sin(angle) * radius}`;
}

/** One ring segment, the first centered at the top, and its middle. */
function segment(index: number, count: number) {
  const span = (Math.PI * 2) / count;
  const start = index * span - Math.PI / 2 - span / 2;
  const end = start + span;
  const middle = start + span / 2;
  const large = span > Math.PI ? 1 : 0;
  const middleRadius = (outer + inner) / 2;

  return {
    path: [
      `M ${point(outer, start + gap / outer)}`,
      `A ${outer} ${outer} 0 ${large} 1 ${point(outer, end - gap / outer)}`,
      `L ${point(inner, end - gap / inner)}`,
      `A ${inner} ${inner} 0 ${large} 0 ${point(inner, start + gap / inner)}`,
      'Z',
    ].join(' '),
    x: center + Math.cos(middle) * middleRadius,
    y: center + Math.sin(middle) * middleRadius,
  };
}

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
  closed: { opacity: 0, scale: 0.6, transition: { duration: 0.16 } },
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
  const [active, setActive] = useState<string | null>(null);
  const [available, setAvailable] = useState(kinds);
  const [links, setLinks] = useState(choices);
  const options = available.filter(
    (kind): kind is Exclude<FlowStepKind, 'source'> => kind !== 'source',
  );

  function close() {
    setJoining(false);
    setExpanded(false);
    setActive(null);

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
            right + 12 + size + 16 - window.innerWidth,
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
        className='nodrag nopan nowheel size-40 min-w-0 overflow-visible rounded-full border-0 bg-transparent p-0 shadow-none drop-shadow-md data-[state=closed]:animate-none data-[state=open]:animate-none'
      >
        <motion.div
          data-query-step-chooser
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
            data-query-step-label
            className='pointer-events-none absolute inset-0 grid place-items-center text-xs text-muted-foreground'
          >
            {active ?? 'Add step'}
          </span>
          {options.map((kind, index) => {
            const Icon = icons[kind];
            const label = kind === 'join' ? 'Join' : stepTitle({ kind });
            const shape = segment(index, options.length);
            const itemClass =
              'group pointer-events-none absolute grid size-8 -translate-1/2 place-items-center rounded-none p-0 focus:bg-transparent data-[disabled]:opacity-100 data-[state=open]:bg-transparent';
            const face = (
              <>
                <svg
                  aria-hidden
                  className='absolute overflow-visible'
                  style={{
                    left: 16 - shape.x,
                    top: 16 - shape.y,
                    width: size,
                    height: size,
                  }}
                  viewBox={`0 0 ${size} ${size}`}
                >
                  <path
                    d={shape.path}
                    className='pointer-events-auto cursor-pointer fill-card stroke-border transition-colors group-data-[highlighted]:fill-accent group-data-[state=open]:fill-accent'
                  />
                </svg>
                <Icon className='relative size-4 text-muted-foreground transition-colors group-data-[highlighted]:text-foreground group-data-[state=open]:text-foreground' />
                <span className='sr-only'>{label}</span>
              </>
            );

            return (
              <motion.div
                key={kind}
                className='pointer-events-none absolute inset-0'
                variants={reducedMotion ? instant : choiceMotion}
              >
                {kind === 'join' ? (
                  <DropdownMenuSub
                    open={joining && expanded}
                    onOpenChange={setJoining}
                  >
                    <DropdownMenuSubTrigger
                      disabled={!expanded}
                      className={cn(itemClass, '[&>svg:last-child]:hidden')}
                      style={{ left: shape.x, top: shape.y }}
                      aria-label={label}
                      onFocus={() => setActive(label)}
                      onBlur={() => setActive(null)}
                    >
                      {face}
                    </DropdownMenuSubTrigger>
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
                  <DropdownMenuItem
                    disabled={!expanded}
                    className={itemClass}
                    style={{ left: shape.x, top: shape.y }}
                    aria-label={label}
                    onFocus={() => setActive(label)}
                    onBlur={() => setActive(null)}
                    onSelect={(event) => {
                      event.preventDefault();
                      close();
                      add(kind);
                    }}
                  >
                    {face}
                  </DropdownMenuItem>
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
