import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { ValueSourceProps } from '@texivora/editor-plugin';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import { GripVertical, Plus, Trash2, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  type Draft,
  type DraftCheck,
  type DraftResult,
  type DraftRule,
  draftOf,
  missingIn,
  newCheck,
  newRule,
  savedDraft,
} from './draft';
import { comparesWith, comparison } from './rules';

type Pickers = Pick<ValueSourceProps, 'valueName' | 'valuePicker' | 'ownValue'>;

const comparisonNames = {
  empty: 'is empty',
  notEmpty: 'is not empty',
  equal: 'is',
  notEqual: 'is not',
  contains: 'contains',
  more: 'is more than',
  less: 'is less than',
} satisfies Record<(typeof comparison.options)[number], string>;

const resultNames = {
  data: 'From data',
  own: 'Set here',
  nothing: 'Nothing',
} satisfies Record<DraftResult['kind'], string>;

/** Chooses one of a few things, by their names. */
function Choice<Value extends string>({
  label,
  value,
  names,
  className,
  onChange,
}: {
  label: string;
  value: Value;
  names: Record<Value, string>;
  className?: string;
  onChange: (value: Value) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as Value)}>
      <SelectTrigger
        size='sm'
        aria-label={label}
        className={cn('text-xs', className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(Object.entries(names) as [Value, string][]).map(([key, name]) => (
          <SelectItem key={key} value={key}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The value that was picked from data, which opens the list to change it. */
function PickedValue({
  label,
  value,
  isResult = false,
  valueName,
  valuePicker,
  onPick,
}: Pick<ValueSourceProps, 'valueName' | 'valuePicker'> & {
  label: string;
  value: DraftCheck['of'];
  isResult?: boolean;
  onPick: (value: NonNullable<DraftCheck['of']>) => void;
}) {
  return valuePicker({
    value,
    isResult,
    onPick,
    children: (
      <Button
        type='button'
        size='sm'
        variant='outline'
        aria-label={value ? `${label}: ${valueName(value)}` : label}
        className='min-w-0 flex-1 justify-start text-xs font-normal'
      >
        <span className={cn('truncate', !value && 'text-muted-foreground')}>
          {value ? valueName(value) : 'Choose a value'}
        </span>
      </Button>
    ),
  });
}

/** What shows, from data, set here or nothing. */
function ResultChoice({
  label,
  result,
  pickers: { valueName, valuePicker, ownValue },
  onChange,
}: {
  label: string;
  result: DraftResult;
  pickers: Pickers;
  onChange: (result: DraftResult) => void;
}) {
  return (
    <div className='flex min-w-0 flex-1 items-center gap-2'>
      <Choice
        label={label}
        value={result.kind}
        names={resultNames}
        className='w-28 shrink-0'
        onChange={(kind) => onChange({ kind })}
      />
      {result.kind === 'data' && (
        <PickedValue
          isResult
          label='Value to show'
          value={result.from}
          valueName={valueName}
          valuePicker={valuePicker}
          onPick={(from) => onChange({ kind: 'data', from })}
        />
      )}
      {result.kind === 'own' && (
        <div className='min-w-0 flex-1'>
          {ownValue({
            value: result.from,
            onChange: (from) => onChange({ kind: 'own', from }),
          })}
        </div>
      )}
    </div>
  );
}

/** Words to compare with, which count once someone is done with them. */
function CompareInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      aria-label='Compare with'
      defaultValue={value}
      maxLength={500}
      className='h-8 min-w-0 flex-1 text-xs'
      onKeyDown={({ key, currentTarget }) => {
        if (key === 'Enter') {
          currentTarget.blur();
        }
      }}
      onBlur={({ target }) => {
        if (target.value !== value) {
          onChange(target.value);
        }
      }}
    />
  );
}

function CheckRow({
  lead,
  check,
  pickers: { valueName, valuePicker },
  onChange,
  onRemove,
}: {
  /** The word before it: If, and, or. */
  lead: ReactNode;
  check: DraftCheck;
  pickers: Pickers;
  onChange: (check: DraftCheck) => void;
  /** Nothing for the only check of a rule. */
  onRemove: (() => void) | undefined;
}) {
  return (
    <div className='flex items-center gap-2'>
      <div className='w-16 shrink-0 text-xs text-muted-foreground'>{lead}</div>
      <PickedValue
        label='Value to look at'
        value={check.of}
        valueName={valueName}
        valuePicker={valuePicker}
        onPick={(of) => onChange({ ...check, of })}
      />
      <Choice
        label='Comparison'
        value={check.is}
        names={comparisonNames}
        className='w-32 shrink-0'
        onChange={(is) => onChange({ ...check, is })}
      />
      {comparesWith(check.is) && (
        <CompareInput
          value={check.than}
          onChange={(than) => onChange({ ...check, than })}
        />
      )}
      {onRemove && (
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label='Remove check'
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

function RuleCard({
  rule,
  position,
  pickers,
  onChange,
  onRemove,
}: {
  rule: DraftRule;
  position: number;
  pickers: Pickers;
  onChange: (rule: DraftRule) => void;
  onRemove: (() => void) | undefined;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: rule.id });
  const { checks, join } = rule;

  return (
    <li
      ref={setNodeRef}
      aria-label={`Rule ${position}`}
      style={{
        transform: transform ? `translateY(${transform.y}px)` : undefined,
        transition,
      }}
      className={cn(
        'relative flex gap-2 rounded-lg border bg-background p-3',
        isDragging && 'z-10 shadow-md',
      )}
    >
      <Button
        ref={setActivatorNodeRef}
        type='button'
        size='icon-xs'
        variant='ghost'
        className='mt-1 cursor-grab touch-none text-muted-foreground'
        {...attributes}
        {...listeners}
        aria-label={`Move rule ${position}`}
      >
        <GripVertical />
      </Button>
      <div className='min-w-0 flex-1 space-y-2'>
        {checks.map((check, index) => (
          <CheckRow
            key={check.id}
            lead={
              index === 1 ? (
                <Choice
                  label='How checks are joined'
                  value={join}
                  names={{ and: 'and', or: 'or' }}
                  onChange={(next) => onChange({ ...rule, join: next })}
                />
              ) : (
                <span className='pl-1'>{index === 0 ? 'If' : join}</span>
              )
            }
            check={check}
            pickers={pickers}
            onChange={(next) =>
              onChange({ ...rule, checks: checks.with(index, next) })
            }
            onRemove={
              checks.length > 1
                ? () =>
                    onChange({
                      ...rule,
                      checks: checks.filter(({ id }) => id !== check.id),
                    })
                : undefined
            }
          />
        ))}
        <div className='flex items-center gap-2'>
          <span className='w-16 shrink-0 pl-1 text-xs text-muted-foreground'>
            show
          </span>
          <ResultChoice
            label={`What rule ${position} shows`}
            result={rule.gives}
            pickers={pickers}
            onChange={(gives) => onChange({ ...rule, gives })}
          />
        </div>
        {checks.length < 10 && (
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='text-xs text-muted-foreground'
            onClick={() =>
              onChange({ ...rule, checks: [...checks, newCheck()] })
            }
          >
            <Plus /> Add check
          </Button>
        )}
      </div>
      {onRemove && (
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label={`Remove rule ${position}`}
          className='mt-1'
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      )}
    </li>
  );
}

/**
 * Rules one below the other, of which the first true one decides. The page has
 * each change at once, and keeps what it had while something is left to choose.
 */
export function Builder({
  settings,
  inputs,
  onChange,
  ...pickers
}: ValueSourceProps) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(settings, inputs));
  const { rules, otherwise } = draft;
  const missing = missingIn(draft);

  function change(changed: Partial<Draft>) {
    const next = { ...draft, ...changed };
    setDraft(next);

    if (!missingIn(next)) {
      onChange(savedDraft(next));
    }
  }

  function move({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id) {
      const places = rules.map(({ id }) => id);
      change({
        rules: arrayMove(
          rules,
          places.indexOf(String(active.id)),
          places.indexOf(String(over.id)),
        ),
      });
    }
  }

  return (
    <div className='max-w-3xl space-y-2'>
      <DndContext collisionDetection={closestCenter} onDragEnd={move}>
        <SortableContext
          items={rules.map(({ id }) => id)}
          strategy={verticalListSortingStrategy}
        >
          <ol className='space-y-2'>
            {rules.map((rule, index) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                position={index + 1}
                pickers={pickers}
                onChange={(next) => change({ rules: rules.with(index, next) })}
                onRemove={
                  rules.length > 1
                    ? () =>
                        change({
                          rules: rules.filter(({ id }) => id !== rule.id),
                        })
                    : undefined
                }
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {rules.length < 20 && (
        <Button
          type='button'
          size='sm'
          variant='outline'
          onClick={() => change({ rules: [...rules, newRule()] })}
        >
          <Plus /> Add rule
        </Button>
      )}
      <div className='flex items-center gap-2 rounded-lg border bg-muted/40 p-3'>
        <span className='w-24 shrink-0 text-xs text-muted-foreground'>
          Otherwise show
        </span>
        <ResultChoice
          label='What shows otherwise'
          result={otherwise}
          pickers={pickers}
          onChange={(next) => change({ otherwise: next })}
        />
      </div>
      {missing && (
        <p role='status' className='text-xs text-muted-foreground'>
          {missing} The page changes after that.
        </p>
      )}
    </div>
  );
}
