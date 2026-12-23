import {
  type ComponentFill,
  type CopyNode,
  spacingValue,
} from '@texivora/kernel';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { Switch } from '@texivora/ui/components/switch';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { useCanvasTheme } from '../canvas/theme';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from '../inspector-row';
import { SpacingInput } from '../size';
import { TokenField } from '../token-field';
import { TokenMenuValue } from '../token-menu';
import { CountInput } from './count-input';

type ListFill = NonNullable<ComponentFill['list']>;

/** The most copies a list's limit may ask for. */
const maximumCopies = 1000;
const overflows = ['show', 'hide', 'scroll'] as const;
const overflowLabels = { show: 'Show', hide: 'Hide', scroll: 'Scroll' };

function overflowOf(list: ListFill) {
  return list.scroll ? 'scroll' : list.clip ? 'hide' : 'show';
}

/**
 * Whether a list shows one copy per item, and how the copies are laid out:
 * which way they go, how many share a line, how many lines there are and
 * what happens to those that do not fit.
 */
export function FillList({
  node,
  list,
  onChange,
}: {
  node: CopyNode;
  list: ListFill | undefined;
  onChange: (list: ListFill | undefined) => void;
}) {
  const { theme } = useCanvasTheme();
  const across = list?.direction === 'horizontal';
  const wraps = across ? list.wrap !== false : list?.rows !== undefined;
  const perLine = across ? list.columns : list?.rows;

  /** Changes how the copies share lines, dropping what no longer applies. */
  function arrange(next: Partial<ListFill>) {
    if (!list) {
      return;
    }

    const {
      columns: _columns,
      rows: _rows,
      limit: _limit,
      wrap: _wrap,
      ...kept
    } = list;
    onChange({ ...kept, ...next });
  }

  /** Changes how many copies share a line, keeping the number of lines. */
  function share(count: number | undefined) {
    if (across && !wraps) {
      arrange({ wrap: false, columns: count });

      return;
    }

    const lines =
      count && list?.limit && perLine
        ? Math.min(
            Math.ceil(list.limit / perLine),
            Math.floor(maximumCopies / count),
          )
        : undefined;

    arrange({
      [across ? 'columns' : 'rows']: count,
      ...(count && lines && { limit: count * lines }),
    });
  }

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
                arrange({ direction: direction as ListFill['direction'] })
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
            <InspectorRowLabel>Wrap</InspectorRowLabel>
            <Switch
              aria-label='Wrap'
              checked={wraps}
              onCheckedChange={(wrap) =>
                arrange(
                  across
                    ? { ...(!wrap && { wrap: false }) }
                    : { ...(wrap && { rows: 3 }) },
                )
              }
            />
          </InspectorRow>
          {(across || wraps) && (
            <CountInput
              label={!across ? 'Per column' : wraps ? 'Per row' : 'In view'}
              // As many as fit, for a row; a column has to be told.
              placeholder='Fit'
              max={across ? 12 : 100}
              required={!across}
              value={perLine}
              onChange={share}
            />
          )}
          {wraps && perLine && (
            <CountInput
              label={across ? 'Rows' : 'Columns'}
              placeholder='All'
              max={Math.floor(maximumCopies / perLine)}
              value={list.limit && Math.ceil(list.limit / perLine)}
              onChange={(lines) => {
                const { limit: _limit, ...kept } = list;
                onChange(lines ? { ...kept, limit: lines * perLine } : kept);
              }}
            />
          )}
          <InspectorRow>
            <InspectorRowLabel className='w-auto'>Overflow</InspectorRowLabel>
            <SegmentedControl
              aria-label='Overflow'
              value={overflowOf(list)}
              onValueChange={(overflow) => {
                const { scroll: _scroll, clip: _clip, ...kept } = list;
                onChange({
                  ...kept,
                  ...(overflow === 'scroll' && { scroll: true }),
                  ...(overflow === 'hide' && { clip: true }),
                });
              }}
            >
              {overflows.map((overflow) => (
                <SegmentedControlItem
                  key={overflow}
                  value={overflow}
                  className='w-auto px-2 text-xs'
                >
                  {overflowLabels[overflow]}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </InspectorRow>
          {(list.scroll || list.clip) &&
            node.height.mode === 'hug' &&
            node.width.mode === 'hug' && (
              <p className='text-muted-foreground'>
                Set a width or height for the list, so there is an edge to go
                past.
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
