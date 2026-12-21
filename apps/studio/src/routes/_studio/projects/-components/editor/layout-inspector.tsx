import {
  type PageLayout,
  type PageNode,
  paddingValue,
  pageLayout,
  spacingValue,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import { Switch } from '@texivora/ui/components/switch';
import { ArrowDown, ArrowRight, MousePointer2, Scan } from 'lucide-react';
import { useState } from 'react';
import { AlignmentGrid, AlignmentGridCell } from './alignment-grid';
import { useCanvasTheme } from './canvas/theme';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { OverrideMarker } from './override-marker';
import { SpacingInput } from './size';
import { TokenField } from './token-field';
import { TokenMenuValue } from './token-menu';

type Rectangle = Extract<PageNode, { type: 'rectangle' }>;
type Place = 'start' | 'center' | 'end';
type Side = keyof PageLayout['padding'];

const places: Place[] = ['start', 'center', 'end'];
const rowNames: Record<Place, string> = {
  start: 'top',
  center: 'middle',
  end: 'bottom',
};
const columnNames: Record<Place, string> = {
  start: 'left',
  center: 'center',
  end: 'right',
};
const sides: [Side, string][] = [
  ['top', 'Top'],
  ['right', 'Right'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
];

const radioItem =
  'flex h-7 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background data-[state=checked]:shadow-sm';

/** The name of a grid position, such as "top left" or "center". */
function positionName(row: Place, column: Place) {
  return row === 'center' && column === 'center'
    ? 'center'
    : `${rowNames[row]} ${columnNames[column]}`;
}

/**
 * How a rectangle lays out its children: direction, then for stacks the
 * alignment grid, distribution, stretching, gap, wrapping and padding.
 * Absolutely placed children ignore padding, so free containers don't show it.
 * The page also sets the width of its content column.
 */
export function LayoutInspector({
  node,
  disabled,
  onChange,
  onLayoutDirection,
  onStretch,
}: {
  node: Rectangle;
  disabled: boolean;
  onChange: (node: PageNode) => void;
  /** Changes direction, placing or freeing the children. */
  onLayoutDirection?:
    | ((direction: PageLayout['direction']) => void)
    | undefined;
  /** Stretches the flowing children across the stack, or stops. */
  onStretch?: ((stretch: boolean) => void) | undefined;
}) {
  const { layout } = node;
  const stack = layout.direction !== 'free';
  const vertical = layout.direction === 'vertical';
  const spaced = layout.justify === 'space-between';
  const stretched = layout.align === 'stretch';
  const { theme } = useCanvasTheme();
  const { top } = paddingValue(layout.padding, theme);
  const spacingTokens = theme?.spacing ?? [];
  // Sides match when they hold the same value or the same token.
  const sideValues = Object.values(layout.padding).map((value) =>
    JSON.stringify(value),
  );
  // Sides that differ always show one by one, so an edit to all of them is
  // never applied by accident; sides that match split on request.
  const [split, setSplit] = useState(false);
  const perSide = split || new Set(sideValues).size > 1;

  function spacingPreview(token: (typeof spacingTokens)[number]) {
    return (
      <TokenMenuValue className='order-last'>{token.value}</TokenMenuValue>
    );
  }

  function allSides(value: PageLayout['padding']['top']) {
    return { top: value, right: value, bottom: value, left: value };
  }

  function change(next: Partial<PageLayout>) {
    onChange({ ...node, layout: { ...layout, ...next } });
  }

  /** Aligns the children to a grid position, as far as the stack allows. */
  function align(row: Place, column: Place) {
    const main = vertical ? row : column;
    const cross = vertical ? column : row;

    if (spaced && !stretched) {
      change({ align: cross });
    } else if (stretched && !spaced) {
      change({ justify: main });
    } else if (!spaced && !stretched) {
      change({ justify: main, align: cross });
    }
  }

  return (
    <InspectorSection>
      <div className='flex items-center'>
        <InspectorSectionTitle>Layout</InspectorSectionTitle>
        <OverrideMarker group='layout' />
      </div>
      <InspectorRow>
        <InspectorRowLabel>Direction</InspectorRowLabel>
        <InspectorRowControl>
          <RadioGroup
            aria-label='Layout direction'
            value={layout.direction}
            disabled={disabled}
            className='flex w-full flex-nowrap gap-0.5 rounded-md bg-muted p-0.5'
            onValueChange={(value) => {
              const parsed = pageLayout.shape.direction.safeParse(value);

              if (!parsed.success) {
                return;
              }

              if (onLayoutDirection) {
                onLayoutDirection(parsed.data);
              } else {
                change({ direction: parsed.data });
              }
            }}
          >
            <RadioGroupItem
              value='free'
              aria-label='Free position'
              title='Free position'
              className={radioItem}
            >
              <MousePointer2 className='size-3.5' />
            </RadioGroupItem>
            <RadioGroupItem
              value='vertical'
              aria-label='Vertical'
              title='Vertical'
              className={radioItem}
            >
              <ArrowDown className='size-3.5' />
            </RadioGroupItem>
            <RadioGroupItem
              value='horizontal'
              aria-label='Horizontal'
              title='Horizontal'
              className={radioItem}
            >
              <ArrowRight className='size-3.5' />
            </RadioGroupItem>
          </RadioGroup>
        </InspectorRowControl>
      </InspectorRow>
      {node.parentId !== null && (
        <InspectorRow>
          <InspectorRowLabel>Scroll contents</InspectorRowLabel>
          <InspectorRowControl>
            <Switch
              aria-label='Scroll contents'
              checked={layout.scroll === true}
              disabled={disabled}
              onCheckedChange={(scroll) => change({ scroll })}
            />
          </InspectorRowControl>
        </InspectorRow>
      )}
      {layout.scroll && node.height.mode === 'hug' && (
        <p className='text-xs text-muted-foreground'>
          Set a fixed height or fill a bounded parent to create a scrolling
          area.
        </p>
      )}
      {stack && (
        <>
          <InspectorRow className='items-start py-1'>
            <InspectorRowLabel className='pt-1'>Alignment</InspectorRowLabel>
            <InspectorRowControl>
              <AlignmentGrid aria-label='Alignment'>
                {places.map((row) =>
                  places.map((column) => {
                    const main = vertical ? row : column;
                    const cross = vertical ? column : row;

                    return (
                      <AlignmentGridCell
                        key={`${row}-${column}`}
                        aria-label={`Align ${positionName(row, column)}`}
                        disabled={disabled || (spaced && stretched)}
                        active={
                          layout.justify === main && layout.align === cross
                        }
                        aligned={
                          (spaced && layout.align === cross) ||
                          (stretched && layout.justify === main)
                        }
                        onClick={() => align(row, column)}
                      />
                    );
                  }),
                )}
              </AlignmentGrid>
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Space between</InspectorRowLabel>
            <InspectorRowControl>
              <Switch
                aria-label='Space between'
                checked={spaced}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  change({ justify: checked ? 'space-between' : 'start' })
                }
              />
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Stretch children</InspectorRowLabel>
            <InspectorRowControl>
              <Switch
                aria-label='Stretch children'
                checked={stretched}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  onStretch
                    ? onStretch(checked)
                    : change({ align: checked ? 'stretch' : 'start' })
                }
              />
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Gap</InspectorRowLabel>
            <InspectorRowControl>
              <TokenField
                label='Gap'
                value={layout.gap}
                tokens={spacingTokens}
                preview={spacingPreview}
                onBind={(gap) => change({ gap })}
                onDetach={() =>
                  change({ gap: spacingValue(layout.gap, theme) })
                }
              >
                <SpacingInput
                  label='Gap'
                  value={spacingValue(layout.gap, theme)}
                  onChange={(gap) => change({ gap })}
                />
              </TokenField>
            </InspectorRowControl>
          </InspectorRow>
          {layout.direction === 'horizontal' && (
            <InspectorRow>
              <InspectorRowLabel>Wrap</InspectorRowLabel>
              <InspectorRowControl>
                <Switch
                  aria-label='Wrap'
                  checked={layout.wrap}
                  disabled={disabled}
                  onCheckedChange={(wrap) => change({ wrap })}
                />
              </InspectorRowControl>
            </InspectorRow>
          )}
          <InspectorRow>
            <InspectorRowLabel>Padding</InspectorRowLabel>
            <InspectorRowControl>
              {!perSide && (
                <TokenField
                  label='Padding'
                  value={layout.padding.top}
                  tokens={spacingTokens}
                  preview={spacingPreview}
                  onBind={(token) => change({ padding: allSides(token) })}
                  onDetach={() => change({ padding: allSides(top) })}
                >
                  <SpacingInput
                    label='Padding'
                    value={top}
                    onChange={(side) => change({ padding: allSides(side) })}
                  />
                </TokenField>
              )}
              <Button
                type='button'
                variant={perSide ? 'secondary' : 'ghost'}
                size='icon'
                aria-label='Padding per side'
                aria-pressed={perSide}
                title='Padding per side'
                className='size-8 shrink-0 cursor-pointer'
                onClick={() => {
                  if (perSide) {
                    change({ padding: allSides(layout.padding.top) });
                  }

                  setSplit(!perSide);
                }}
              >
                <Scan className='size-3.5' />
              </Button>
            </InspectorRowControl>
          </InspectorRow>
          {perSide &&
            sides.map(([side, label]) => (
              <InspectorRow key={side}>
                <InspectorRowLabel className='pl-3'>{label}</InspectorRowLabel>
                <InspectorRowControl>
                  <TokenField
                    label={`Padding ${label.toLowerCase()}`}
                    value={layout.padding[side]}
                    tokens={spacingTokens}
                    preview={spacingPreview}
                    onBind={(token) =>
                      change({ padding: { ...layout.padding, [side]: token } })
                    }
                    onDetach={() =>
                      change({
                        padding: {
                          ...layout.padding,
                          [side]: spacingValue(layout.padding[side], theme),
                        },
                      })
                    }
                  >
                    <SpacingInput
                      label={`Padding ${label.toLowerCase()}`}
                      value={spacingValue(layout.padding[side], theme)}
                      onChange={(value) =>
                        change({
                          padding: { ...layout.padding, [side]: value },
                        })
                      }
                    />
                  </TokenField>
                </InspectorRowControl>
              </InspectorRow>
            ))}
        </>
      )}
      {node.parentId === null && (
        <>
          <InspectorRow>
            <InspectorRowLabel>Content width</InspectorRowLabel>
            <InspectorRowControl>
              <SpacingInput
                label='Content width'
                value={layout.contentWidth ?? 0}
                onChange={(value) =>
                  change({ contentWidth: Math.round(value) })
                }
              />
            </InspectorRowControl>
          </InspectorRow>
          <p className='text-xs text-muted-foreground'>
            The widest the page's content gets, centered on wider screens. 0
            uses the full width.
          </p>
        </>
      )}
    </InspectorSection>
  );
}
