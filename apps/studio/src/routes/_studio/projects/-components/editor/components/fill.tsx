import {
  type Component,
  type ComponentFill,
  type ComponentProp,
  type CopyNode,
  spacingValue,
} from '@texivora/kernel';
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
  SelectItem,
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
import { useComponents } from '../../../-hooks/components';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import {
  fillCopy,
  fittingColumns,
  setCopyList,
  setFilledProp,
  unfillCopy,
} from '../../../-utils/component-fill';
import type { LinkableVariable } from '../../../-utils/variables';
import { BarButton } from '../bar-button';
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

  function choose(id: string) {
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
        <BarButton label='Fill from' active={fill !== undefined}>
          <DatabaseZap />
        </BarButton>
      </PopoverTrigger>
      <PopoverContent
        side='right'
        align='start'
        collisionBoundary={viewport}
        collisionPadding={8}
        sticky='always'
        className='w-72 gap-2 p-3 text-xs'
      >
        <PopoverHeader>
          <PopoverTitle className='text-xs'>Fill from</PopoverTitle>
        </PopoverHeader>
        <Select value={fill?.variable ?? 'none'} onValueChange={choose}>
          <SelectTrigger
            size='sm'
            aria-label='Fill from variable'
            className='w-full text-xs'
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='none'>Nothing</SelectItem>
            {fill && !variable && (
              <SelectItem value={fill.variable}>Missing variable</SelectItem>
            )}
            {variables.map((item) => (
              <SelectItem key={item.variable.id} value={item.variable.id}>
                {item.variable.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {fill && variable && (
          <>
            <FillList
              list={fill.list}
              shape={variable.shape}
              onChange={(list) =>
                commit(setCopyList(document, node.id, component, list))
              }
            />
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
          </>
        )}
        <NewVariableLink onClick={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

/** Whether a list shows one copy per item, and how they are stacked. */
function FillList({
  list,
  shape,
  onChange,
}: {
  list: ListFill | undefined;
  shape: LinkableVariable['shape'];
  onChange: (list: ListFill | undefined) => void;
}) {
  const { theme } = useCanvasTheme();

  return (
    <>
      {(shape === 'list' || list) && (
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
      )}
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
        {prop.kind === 'text' && value && (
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
