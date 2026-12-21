import { useDebouncedCallback } from '@tanstack/react-pacer';
import { Link } from '@tanstack/react-router';
import type {
  CollectionField,
  PageDocument,
  PageNode,
  Variable,
} from '@texivora/kernel';
import {
  checkFlow,
  columnsAt,
  type Flow,
  type FlowCondition,
  type FlowOperator,
  filterList,
  flowOf,
  flowSql,
  isListFlow,
  limitList,
  listLimit,
  operatorsFor,
  operatorWords,
  parseQuery,
  type Query,
  sortList,
} from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  AlignLeft,
  Calendar,
  Columns3,
  Hash,
  ImageIcon,
  LayoutGrid,
  Link2,
  List,
  type LucideIcon,
  Plus,
  Rows3,
  Type,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCollections } from '../../../-hooks/collections';
import { useSaveVariables, useVariables } from '../../../-hooks/variables';
import { addListField, listFieldKinds } from '../../../-utils/layers';
import { inputNumber } from '../../../-utils/number-input';
import { referenceKey } from '../../query/column-select';
import { ValueInput } from '../../query/value-input';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from '../inspector-row';
import { InspectorSection, InspectorSectionTitle } from '../inspector-section';
import { InspectorSelectTrigger } from '../inspector-select-trigger';
import { NumberInput } from '../number-input';

type Rectangle = Extract<PageNode, { type: 'rectangle' }>;
type Arrangement = 'stack' | 'row' | 'grid';

const fieldIcons: Partial<Record<CollectionField['type'], LucideIcon>> = {
  text: Type,
  'long-text': AlignLeft,
  number: Hash,
  date: Calendar,
  choice: List,
  image: ImageIcon,
  link: Link2,
};

/** Stored order, when a list is not sorted by a field. */
const unsorted = 'stored';

function arrangementOf(node: Rectangle): Arrangement {
  if (node.layout.direction !== 'horizontal') {
    return 'stack';
  }

  return node.layout.columns === undefined ? 'row' : 'grid';
}

/** A list's layout as Stack, Row or Grid shows it. */
function arranged(node: Rectangle, arrangement: Arrangement): Rectangle {
  const { columns: _columns, ...layout } = node.layout;

  if (arrangement === 'stack') {
    return { ...node, layout: { ...layout, direction: 'vertical' } };
  }

  if (arrangement === 'row') {
    return { ...node, layout: { ...layout, direction: 'horizontal' } };
  }

  return {
    ...node,
    layout: {
      ...layout,
      direction: 'horizontal',
      align: 'stretch',
      columns: node.layout.columns ?? 3,
    },
  };
}

/** The flow of a list's variable, or `null` when it was written by hand. */
function variableFlow(
  variable: Variable | undefined,
  collections: ReturnType<typeof useCollections>,
) {
  if (variable?.source.type !== 'query') {
    return null;
  }

  try {
    const flow = flowOf(variable.source.query as Query, collections);

    return flow && isListFlow(flow) ? flow : null;
  } catch {
    return null;
  }
}

/** One condition of a list's filter: a field, how it compares, and with what. */
function ConditionRow({
  flow,
  condition,
  number,
  onChange,
  onRemove,
}: {
  flow: Flow;
  condition: FlowCondition;
  number: number;
  onChange: (condition: FlowCondition) => void;
  onRemove: () => void;
}) {
  const collections = useCollections();
  const choices = columnsAt(flow, collections, { kind: 'filter' });
  const column = choices.find(
    (choice) =>
      referenceKey(choice.reference) === referenceKey(condition.reference),
  );
  const type = column?.type ?? 'unknown';
  const needsValue =
    condition.operator !== 'empty' && condition.operator !== 'filled';

  return (
    <li className='space-y-1 rounded-md bg-muted/40 p-1.5'>
      <div className='flex items-center gap-1'>
        <Select
          value={referenceKey(condition.reference)}
          onValueChange={(key) => {
            const next = choices.find(
              (choice) => referenceKey(choice.reference) === key,
            );

            if (!next) {
              return;
            }

            const operators = operatorsFor(next.type);

            onChange({
              reference: next.reference,
              operator: operators.includes(condition.operator)
                ? condition.operator
                : (operators[0] ?? '='),
              value: null,
            });
          }}
        >
          <InspectorSelectTrigger
            aria-label={`Field of filter ${number}`}
            className='min-w-0 flex-1'
          >
            <SelectValue placeholder='Field' />
          </InspectorSelectTrigger>
          <SelectContent className='z-100'>
            {choices.map((choice) => (
              <SelectItem
                key={referenceKey(choice.reference)}
                value={referenceKey(choice.reference)}
              >
                {choice.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type='button'
          size='icon-sm'
          variant='ghost'
          aria-label={`Remove filter ${number}`}
          title='Remove filter'
          className='cursor-pointer'
          onClick={onRemove}
        >
          <X />
        </Button>
      </div>
      <div className='flex items-center gap-1'>
        <Select
          value={condition.operator}
          onValueChange={(operator) =>
            onChange({
              ...condition,
              operator: operator as FlowOperator,
              value:
                operator === 'empty' || operator === 'filled'
                  ? null
                  : condition.value,
            })
          }
        >
          <InspectorSelectTrigger
            aria-label={`Comparison of filter ${number}`}
            className='w-28 shrink-0'
          >
            <SelectValue />
          </InspectorSelectTrigger>
          <SelectContent className='z-100'>
            {operatorsFor(type).map((operator) => (
              <SelectItem key={operator} value={operator}>
                {operatorWords(operator, type)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {needsValue && (
          <ValueInput
            key={referenceKey(condition.reference)}
            type={type}
            field={column?.field ?? null}
            value={condition.value}
            label={`Value of filter ${number}`}
            onChange={(value) => onChange({ ...condition, value })}
          />
        )}
      </div>
    </li>
  );
}

/**
 * What a list shows: its collection's fields to add to its item, which
 * items in what order, and whether they stack, sit in a row or a grid.
 * Its sort, filters and limit are its variable's query, saved as they
 * change; a query written by hand is edited beside the canvas instead.
 */
export function ListSection({
  node,
  document: page,
  onChange,
  onPageChange,
}: {
  node: Rectangle;
  /** The page the list belongs to. */
  document: PageDocument;
  onChange: (node: PageNode) => void;
  /** Replaces the page, as adding a field to the list's item does. */
  onPageChange?: ((document: PageDocument) => void) | undefined;
}) {
  const collections = useCollections();
  const listVariable = node.list?.variable ?? '';
  const { document: variables } = useVariables();
  const saveVariables = useSaveVariables();
  const variable = variables.variables.find((item) => item.id === listVariable);
  const saved = useMemo(
    () => variableFlow(variable, collections),
    [variable, collections],
  );
  // Edits show at once; a flow that does not check yet, such as a filter
  // without its value, waits to be saved.
  const [draft, setDraft] = useState<Flow | null>(null);
  const flow = draft ?? saved;
  const collection = collections.find(
    (item) => item.id === flow?.source.collectionId,
  );
  const persist = useDebouncedCallback(
    (next: Flow) => {
      const parsed = parseQuery(flowSql(next, collections), collections);

      if (!parsed.query || !variable) {
        return;
      }

      const query = JSON.parse(JSON.stringify(parsed.query));

      saveVariables.mutate(
        (current) => ({
          ...current,
          variables: current.variables.map((item) =>
            item.id === variable.id && item.source.type === 'query'
              ? { ...item, source: { ...item.source, query } }
              : item,
          ),
        }),
        {
          onSuccess: () =>
            setDraft((editing) => (editing === next ? null : editing)),
        },
      );
    },
    { wait: 400, onUnmount: (debouncer) => debouncer.flush() },
  );

  function edit(next: Flow) {
    setDraft(next);

    if (checkFlow(next, collections).length === 0) {
      persist(next);
    }
  }

  const arrangement = arrangementOf(node);
  const fields = (collection?.fields ?? []).filter(
    (field) => field.type in listFieldKinds,
  );
  const sortChoices = flow
    ? columnsAt(flow, collections, { kind: 'sort' })
    : [];
  const ordering = flow?.sort?.[0];
  const conditions = flow?.filter?.conditions ?? [];
  const firstFilter = flow
    ? columnsAt(flow, collections, { kind: 'filter' })[0]
    : undefined;
  const limit = flow ? listLimit(flow) : null;

  return (
    <InspectorSection aria-label='List'>
      <InspectorSectionTitle>List</InspectorSectionTitle>
      <p className='text-xs text-muted-foreground'>
        {collection
          ? `Shows ${collection.name}, once for each item.`
          : 'Shows its variable, once for each row.'}
      </p>
      {collection && fields.length > 0 && onPageChange && (
        <div className='space-y-1 pt-1'>
          <p className='text-xs text-muted-foreground'>
            Click a field to add it to the item.
          </p>
          <ul aria-label='Fields' className='flex flex-wrap gap-1'>
            {fields.map((field) => {
              const Icon = fieldIcons[field.type] ?? Type;

              return (
                <li key={field.id}>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    aria-label={`Add ${field.name}`}
                    className='h-7 cursor-pointer gap-1 px-2 text-xs'
                    onClick={() =>
                      onPageChange(
                        addListField(page, node.id, field, listVariable),
                      )
                    }
                  >
                    <Icon className='size-3.5 text-muted-foreground' />
                    {field.name}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {flow ? (
        <>
          <InspectorRow>
            <InspectorRowLabel>Sort by</InspectorRowLabel>
            <InspectorRowControl>
              <Select
                value={ordering ? referenceKey(ordering.reference) : unsorted}
                onValueChange={(key) => {
                  const choice = sortChoices.find(
                    (item) => referenceKey(item.reference) === key,
                  );

                  edit(
                    sortList(
                      flow,
                      choice
                        ? {
                            reference: choice.reference,
                            direction: ordering?.direction ?? 'asc',
                          }
                        : null,
                    ),
                  );
                }}
              >
                <InspectorSelectTrigger aria-label='Sort by'>
                  <SelectValue />
                </InspectorSelectTrigger>
                <SelectContent className='z-100'>
                  <SelectItem value={unsorted}>Order added</SelectItem>
                  {sortChoices.map((choice) => (
                    <SelectItem
                      key={referenceKey(choice.reference)}
                      value={referenceKey(choice.reference)}
                    >
                      {choice.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </InspectorRowControl>
          </InspectorRow>
          {ordering && (
            <InspectorRow>
              <InspectorRowLabel>Order</InspectorRowLabel>
              <InspectorRowControl>
                <Select
                  value={ordering.direction}
                  onValueChange={(direction) =>
                    edit(
                      sortList(flow, {
                        ...ordering,
                        direction: direction === 'desc' ? 'desc' : 'asc',
                      }),
                    )
                  }
                >
                  <InspectorSelectTrigger aria-label='Sort order'>
                    <SelectValue />
                  </InspectorSelectTrigger>
                  <SelectContent className='z-100'>
                    <SelectItem value='asc'>Ascending</SelectItem>
                    <SelectItem value='desc'>Descending</SelectItem>
                  </SelectContent>
                </Select>
              </InspectorRowControl>
            </InspectorRow>
          )}
          <div className='space-y-1 pt-1'>
            <div className='flex items-center justify-between'>
              <span className='text-xs text-muted-foreground'>Only show</span>
              {firstFilter && (
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  className='h-7 cursor-pointer gap-1 px-2 text-xs'
                  onClick={() =>
                    edit(
                      filterList(flow, [
                        ...conditions,
                        {
                          reference: firstFilter.reference,
                          operator: operatorsFor(firstFilter.type)[0] ?? '=',
                          value: null,
                        },
                      ]),
                    )
                  }
                >
                  <Plus className='size-3.5' />
                  Add filter
                </Button>
              )}
            </div>
            {conditions.length > 0 && (
              <ul aria-label='Filters' className='space-y-1'>
                {conditions.map((condition, index) => (
                  <ConditionRow
                    // biome-ignore lint/suspicious/noArrayIndexKey: a filter is its place in the list.
                    key={index}
                    flow={flow}
                    condition={condition}
                    number={index + 1}
                    onChange={(next) =>
                      edit(
                        filterList(
                          flow,
                          conditions.map((other, place) =>
                            place === index ? next : other,
                          ),
                        ),
                      )
                    }
                    onRemove={() =>
                      edit(
                        filterList(
                          flow,
                          conditions.filter((_other, place) => place !== index),
                        ),
                      )
                    }
                  />
                ))}
              </ul>
            )}
          </div>
          <InspectorRow>
            <InspectorRowLabel>Show at most</InspectorRowLabel>
            <InspectorRowControl>
              <NumberInput
                aria-label='Show at most'
                min={1}
                max={1000}
                step={1}
                placeholder='All'
                defaultValue={limit ?? ''}
                onChange={(event) => {
                  const text = event.currentTarget.value.trim();
                  const value = inputNumber(event.currentTarget);

                  if (text === '') {
                    edit(limitList(flow, null));
                  } else if (
                    value !== undefined &&
                    Number.isInteger(value) &&
                    value >= 1 &&
                    value <= 1000
                  ) {
                    edit(limitList(flow, value));
                  }
                }}
              />
            </InspectorRowControl>
          </InspectorRow>
        </>
      ) : (
        variable?.source.type === 'query' && (
          <div className='space-y-1 pt-1'>
            <p className='text-xs text-muted-foreground'>
              This list’s query was written by hand, so its items are chosen in
              the query.
            </p>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-7 text-xs'
              asChild
            >
              <Link
                to='.'
                resetScroll={false}
                search={(previous) => ({
                  ...previous,
                  queryVariable: variable.id,
                })}
              >
                Edit query
              </Link>
            </Button>
          </div>
        )
      )}
      <InspectorRow>
        <InspectorRowLabel>Layout</InspectorRowLabel>
        <InspectorRowControl>
          <RadioGroup
            aria-label='List layout'
            value={arrangement}
            className='flex w-full flex-nowrap gap-0.5 rounded-md bg-muted p-0.5'
            onValueChange={(value) => {
              if (value === 'stack' || value === 'row' || value === 'grid') {
                onChange(arranged(node, value));
              }
            }}
          >
            {(
              [
                ['stack', 'Stack', Rows3],
                ['row', 'Row', Columns3],
                ['grid', 'Grid', LayoutGrid],
              ] as const
            ).map(([value, label, Icon]) => (
              <RadioGroupItem
                key={value}
                value={value}
                aria-label={label}
                title={label}
                className='flex h-7 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
              >
                <Icon className='size-3.5' />
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </InspectorRowControl>
      </InspectorRow>
      {arrangement === 'grid' && (
        <InspectorRow>
          <InspectorRowLabel>Columns</InspectorRowLabel>
          <InspectorRowControl>
            <NumberInput
              aria-label='Columns'
              min={1}
              max={12}
              step={1}
              value={node.layout.columns ?? 3}
              onChange={(event) => {
                const value = inputNumber(event.currentTarget);

                if (
                  value !== undefined &&
                  Number.isInteger(value) &&
                  value >= 1 &&
                  value <= 12
                ) {
                  onChange({
                    ...node,
                    layout: { ...node.layout, columns: value },
                  });
                }
              }}
            />
          </InspectorRowControl>
        </InspectorRow>
      )}
    </InspectorSection>
  );
}
