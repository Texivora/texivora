import { Link } from '@tanstack/react-router';
import {
  type Component,
  type ComponentFill,
  type ComponentProp,
  type CopyNode,
  createVariable,
  spacingValue,
} from '@texivora/kernel';
import { parseQuery } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import {
  ArrowDown,
  ArrowRight,
  DatabaseZap,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import { useCollections } from '../../../-hooks/collections';
import { useComponents } from '../../../-hooks/components';
import { useEditedPage } from '../../../-hooks/edited-page';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { useSaveVariables } from '../../../-hooks/variables';
import {
  fillCopy,
  fittingColumns,
  setCopyList,
  setFilledProp,
  unfillCopy,
} from '../../../-utils/component-fill';
import { propBindingSlots } from '../../../-utils/component-props';
import {
  allItemsSql,
  type LinkableVariable,
  variableColumns,
  variableNameFrom,
} from '../../../-utils/variables';
import { BarButton, BarPopoverContent } from '../bar-button';
import { useCanvasViewport } from '../canvas/overlay';
import { useCanvasTheme } from '../canvas/theme';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from '../inspector-row';
import { ValueDisplayInput } from '../links/display';
import { NewVariableLink } from '../links/new-variable';
import { SpacingInput } from '../size';
import { usePageSource } from '../states/source';
import { TokenField } from '../token-field';
import { TokenMenuValue } from '../token-menu';

type ListFill = NonNullable<ComponentFill['list']>;

/** Chooses the variable that fills a copy, and how its data is shown. */
export function CopyFill({ node }: { node: CopyNode }) {
  const [open, setOpen] = useState(false);
  const viewport = useCanvasViewport();
  const source = usePageSource();
  const variables = useLinkableVariables();
  const collections = useCollections();
  const page = useEditedPage();
  const saveVariables = useSaveVariables();
  const { document: components } = useComponents();
  const component = components.components.find(
    (item) => item.id === node.component,
  );

  if (!source || !component) {
    return null;
  }

  const { commit, document } = source;
  const { fill } = node;
  const variable = variables.find(
    (item) => item.variable.id === fill?.variable,
  );

  async function connectCollection(id: string) {
    const collection = collections.find((item) => item.id === id);

    if (!collection || !source || !component) {
      return;
    }

    const sql = allItemsSql(collection);
    const { query } = parseQuery(sql, collections);

    if (!query) {
      return;
    }

    let createdId = '';

    try {
      const saved = await saveVariables.mutateAsync((current) => {
        const created = createVariable(
          current,
          variableNameFrom(collection.slug),
          {
            type: 'query',
            query: JSON.parse(JSON.stringify(query)),
            inputs: {},
          },
          page.id,
        );
        createdId = created.id;

        return { ...current, variables: [...current.variables, created] };
      });
      const created = saved.variables.variables.find(
        (item) => item.id === createdId,
      );
      const latest = source.latest();

      if (
        created &&
        latest.document.nodes.some(
          (item) =>
            item.id === node.id &&
            item.type === 'component' &&
            item.component === component.id,
        )
      ) {
        latest.commit(
          fillCopy(latest.document, node.id, component, {
            variable: created,
            ...variableColumns(created, sql, collections),
          }),
        );
      }
    } catch {
      // The variable mutation reports the failure and leaves the copy as it was.
    }
  }

  function choose(id: string) {
    if (id.startsWith('collection:')) {
      void connectCollection(id.slice('collection:'.length));

      return;
    }

    const next = variables.find((item) => item.variable.id === id);

    if (!component || id === fill?.variable) {
      return;
    }

    commit(
      next
        ? fillCopy(document, node.id, component, next)
        : unfillCopy(document, node.id, component),
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <BarButton label='Connect data' active={fill !== undefined}>
          <DatabaseZap />
        </BarButton>
      </PopoverTrigger>
      <BarPopoverContent
        side='right'
        align='start'
        collisionBoundary={viewport}
        collisionPadding={8}
        sticky='always'
        className='w-72 gap-2 p-3 text-xs'
      >
        <PopoverHeader>
          <PopoverTitle className='text-xs'>Connect data</PopoverTitle>
        </PopoverHeader>
        <Select
          value={fill?.variable ?? 'none'}
          onValueChange={choose}
          disabled={saveVariables.isPending}
        >
          <SelectTrigger
            size='sm'
            aria-label='Data source'
            className='w-full text-xs'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='none'>Nothing</SelectItem>
            {fill && !variable && (
              <SelectItem value={fill.variable}>Missing variable</SelectItem>
            )}
            {collections.length > 0 && (
              <SelectGroup>
                <SelectLabel>Collections</SelectLabel>
                {collections.map((item) => (
                  <SelectItem key={item.id} value={`collection:${item.id}`}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
            {variables.length > 0 && (
              <SelectGroup>
                <SelectLabel>Variables</SelectLabel>
                {variables.map((item) => (
                  <SelectItem key={item.variable.id} value={item.variable.id}>
                    {item.variable.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
          </SelectContent>
        </Select>
        {fill && variable && (
          <>
            {variable.variable.source.type === 'query' && (
              <Button
                asChild
                size='sm'
                variant='outline'
                onClick={() => setOpen(false)}
              >
                <Link
                  to='.'
                  resetScroll={false}
                  search={(previous) => ({
                    ...previous,
                    queryVariable: variable.variable.id,
                  })}
                >
                  Filter, sort, or edit query
                </Link>
              </Button>
            )}
            <FillList
              list={fill.list}
              onChange={(list) =>
                commit(setCopyList(document, node.id, component, list))
              }
            />
            {component.props.length > 0 && (
              <fieldset className='grid gap-2 border-t pt-2'>
                <legend className='pr-2 font-medium'>Field mapping</legend>
                {component.props.map((prop) => (
                  <FilledProp
                    key={prop.id}
                    component={component}
                    prop={prop}
                    variable={variable}
                    value={fill.props[prop.id]}
                    onChange={(column) =>
                      commit(setFilledProp(document, node.id, prop.id, column))
                    }
                  />
                ))}
              </fieldset>
            )}
          </>
        )}
        <NewVariableLink onClick={() => setOpen(false)} />
      </BarPopoverContent>
    </Popover>
  );
}

/** Whether a list shows one copy per item, and how they are stacked. */
function FillList({
  list,
  onChange,
}: {
  list: ListFill | undefined;
  onChange: (list: ListFill | undefined) => void;
}) {
  const { theme } = useCanvasTheme();

  return (
    <>
      <InspectorRow>
        <InspectorRowLabel className='w-auto'>
          One copy per item
        </InspectorRowLabel>
        <Switch
          aria-label='One copy per item'
          checked={list !== undefined}
          onCheckedChange={(checked) =>
            onChange(checked ? { direction: 'vertical', gap: 16 } : undefined)
          }
        />
      </InspectorRow>
      {list && (
        <>
          <InspectorRow>
            <InspectorRowLabel>Direction</InspectorRowLabel>
            <SegmentedControl
              aria-label='List direction'
              value={list.direction}
              onValueChange={(direction) =>
                onChange({
                  ...list,
                  direction: direction as ListFill['direction'],
                })
              }
            >
              <SegmentedControlItem value='vertical' aria-label='Down'>
                <ArrowDown />
              </SegmentedControlItem>
              <SegmentedControlItem value='horizontal' aria-label='Across'>
                <ArrowRight />
              </SegmentedControlItem>
            </SegmentedControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel className='w-auto'>
              Scroll inside frame
            </InspectorRowLabel>
            <Switch
              aria-label='Scroll inside frame'
              checked={list.scroll === true}
              onCheckedChange={(scroll) => onChange({ ...list, scroll })}
            />
          </InspectorRow>
          {list.scroll && (
            <p className='text-muted-foreground'>
              Set the copy’s height to bound the scrolling area.
            </p>
          )}
          <InspectorRow>
            <InspectorRowLabel>Gap</InspectorRowLabel>
            <InspectorRowControl>
              <TokenField
                label='Gap'
                value={list.gap}
                tokens={theme?.spacing ?? []}
                preview={(token) => (
                  <TokenMenuValue className='order-last'>
                    {token.value}
                  </TokenMenuValue>
                )}
                onBind={(gap) => onChange({ ...list, gap })}
                onDetach={() =>
                  onChange({ ...list, gap: spacingValue(list.gap, theme) })
                }
              >
                <SpacingInput
                  label='Gap'
                  value={spacingValue(list.gap, theme)}
                  onChange={(gap) => onChange({ ...list, gap })}
                />
              </TokenField>
            </InspectorRowControl>
          </InspectorRow>
        </>
      )}
    </>
  );
}

/** Select values of columns are prefixed, so no column's name is taken. */
const columnPrefix = 'column:';

/** The column that gives one prop its value, and how a text shows it. */
function FilledProp({
  component,
  prop,
  variable,
  value,
  onChange,
}: {
  component: Pick<Component, 'design'>;
  prop: ComponentProp;
  variable: LinkableVariable;
  value: ComponentFill['props'][string] | undefined;
  onChange: (value: ComponentFill['props'][string] | undefined) => void;
}) {
  const columns = fittingColumns(component, prop, variable.columns);
  const column = columns.find((item) => item.key === value?.column);

  return (
    <InspectorRow>
      <InspectorRowLabel title={prop.name}>{prop.name}</InspectorRowLabel>
      <InspectorRowControl>
        <Select
          value={value ? `${columnPrefix}${value.column}` : ''}
          onValueChange={(key) =>
            onChange(
              key === 'own'
                ? undefined
                : { column: key.slice(columnPrefix.length) },
            )
          }
        >
          <SelectTrigger
            size='sm'
            aria-label={`${prop.name} from`}
            className='min-w-0 flex-1 text-xs'
          >
            <SelectValue placeholder='Own value' />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='own'>Own value</SelectItem>
            {value && !column && (
              <SelectItem value={`${columnPrefix}${value.column}`}>
                Missing column
              </SelectItem>
            )}
            {columns.map((item) => (
              <SelectItem key={item.key} value={`${columnPrefix}${item.key}`}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {propBindingSlots(component.design, prop).includes('text') && value && (
          <Popover>
            <PopoverTrigger asChild>
              <BarButton label={`Format ${prop.name}`}>
                <SlidersHorizontal />
              </BarButton>
            </PopoverTrigger>
            <PopoverContent
              side='right'
              align='start'
              className='w-56 gap-2 p-3'
            >
              <PopoverHeader>
                <PopoverTitle className='text-xs'>{prop.name}</PopoverTitle>
              </PopoverHeader>
              <ValueDisplayInput
                value={value.display}
                type={column?.type}
                onChange={(display) => onChange({ ...value, display })}
              />
            </PopoverContent>
          </Popover>
        )}
      </InspectorRowControl>
    </InspectorRow>
  );
}
