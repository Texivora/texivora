import {
  anchoredPosition,
  type PageDocument,
  type PageFrame,
  type PageLayout,
  type PageNode,
  type PagePosition,
  pageFrame,
  pageFrames,
  pageLayout,
  pageNode,
  pagePosition,
  shapeOperation,
  withPageFrame,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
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
import { SidebarContent, SidebarHeader } from '@texivora/ui/components/sidebar';
import { Textarea } from '@texivora/ui/components/textarea';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Laptop,
  type LucideIcon,
  Monitor,
  MousePointer2,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { displayNumber, snappedBox } from '../../-utils/layers';
import { inputNumber } from '../../-utils/number-input';
import { shapeLabels } from '../../-utils/shapes';
import { AlignmentBar } from './alignment';
import { AppearanceInspector } from './appearance';
import type { SelectionAction } from './canvas/menu';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { InspectorSelectTrigger } from './inspector-select-trigger';
import { nodeIcon, shapeIcons } from './node-icons';
import { NumberInput } from './number-input';
import { SizeInput, SpacingInput } from './size';

const frameLabels: Record<PageFrame, string> = {
  desktop: 'Desktop',
  laptop: 'Laptop',
  tablet: 'Tablet',
  phone: 'Phone',
};

const frameIcons: Record<PageFrame, LucideIcon> = {
  desktop: Monitor,
  laptop: Laptop,
  tablet: Tablet,
  phone: Smartphone,
};

const horizontalPins: [PagePosition['horizontal'], string][] = [
  ['left', 'Left'],
  ['right', 'Right'],
  ['center', 'Center'],
  ['stretch', 'Left and right'],
];

const verticalPins: [PagePosition['vertical'], string][] = [
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['center', 'Center'],
  ['stretch', 'Top and bottom'],
];

/** The rendered size of an element on the canvas, in logical pixels. */
function measured(id: string, axis: 'offsetWidth' | 'offsetHeight') {
  return () =>
    document.querySelector<HTMLElement>(
      `[data-element-id="${CSS.escape(id)}"]`,
    )?.[axis] ?? 100;
}

/** An element's box in the parent it is placed in, in logical pixels. */
function placedBox(id: string) {
  const element = document.querySelector<HTMLElement>(
    `[data-element-id="${CSS.escape(id)}"]`,
  );
  const parent = element?.parentElement?.closest<HTMLElement>(
    '[data-node-children]',
  );

  if (!element || !parent) {
    return undefined;
  }

  const bounds = parent.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = bounds.width / parent.offsetWidth || 1;

  return {
    box: snappedBox({
      x: (box.left - bounds.left) / scale,
      y: (box.top - bounds.top) / scale,
      width: box.width / scale,
      height: box.height / scale,
    }),
    parent: { width: parent.offsetWidth, height: parent.offsetHeight },
  };
}

export function ElementInspector({
  node,
  document: page,
  disabled,
  arrangeable = 0,
  onAction,
  onChange,
  onPageChange,
  onLayoutDirection,
  onMove,
  onRemove,
  pageDetails,
  children,
  className,
}: {
  node: PageNode;
  /** The page the element belongs to. */
  document: PageDocument;
  disabled: boolean;
  /** How many selected elements alignment can move. */
  arrangeable?: number;
  onAction?: ((action: SelectionAction) => void) | undefined;
  onChange: (node: PageNode) => void;
  /** Replaces the whole page, as switching its frame does. */
  onPageChange?: (document: PageDocument) => void;
  /** Changes a rectangle's layout direction, placing or freeing its children. */
  onLayoutDirection?: (direction: PageLayout['direction']) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  /** Page-level fields, shown when the page itself is selected. */
  pageDetails?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const Icon = nodeIcon(node);
  const operation = node.type === 'rectangle' ? node.operation : undefined;
  const isRoot = node.parentId === null;
  const frame = isRoot ? pageFrame(page) : undefined;
  const FrameIcon = frame ? frameIcons[frame] : undefined;

  /** Pins the element to other edges without moving it. */
  function pin(anchors: Pick<PagePosition, 'horizontal' | 'vertical'>) {
    const placed = placedBox(node.id);

    if (placed) {
      onChange({
        ...node,
        position: anchoredPosition(anchors, placed.box, placed.parent),
      });
    }
  }

  return (
    <aside
      aria-label='Element inspector'
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto border-t bg-card text-sm lg:border-t-0 lg:border-l',
        className,
      )}
    >
      <SidebarHeader className='sticky top-0 z-10 h-12 flex-row items-center gap-2 border-b bg-card px-4'>
        <Icon className='size-4 text-muted-foreground' />
        <h2 className='mr-auto text-xs font-semibold capitalize'>
          {isRoot ? 'Page' : operation ? 'Combined shape' : node.type}
        </h2>
        {children}
      </SidebarHeader>
      <SidebarContent className='pb-24'>
        <fieldset disabled={disabled} className='min-w-0 divide-y'>
          {!isRoot && onAction && (
            <div className='px-3 py-2'>
              <AlignmentBar
                count={arrangeable}
                disabled={disabled}
                onAction={onAction}
              />
            </div>
          )}
          <InspectorSection>
            <InspectorSectionTitle>Layer</InspectorSectionTitle>
            <InspectorRow>
              <InspectorRowLabel>Name</InspectorRowLabel>
              <InspectorRowControl>
                <Input
                  aria-label='Layer name'
                  key={node.id}
                  defaultValue={node.name ?? ''}
                  placeholder={
                    operation
                      ? shapeLabels[operation]
                      : node.type === 'rectangle' && node.isGroup
                        ? 'Group'
                        : node.type
                  }
                  maxLength={100}
                  className='h-8 text-xs'
                  onBlur={(event) => {
                    const name = event.target.value.trim();
                    onChange({ ...node, name: name || undefined });
                  }}
                />
              </InspectorRowControl>
            </InspectorRow>
            {!isRoot && (
              <InspectorRow>
                <InspectorRowLabel>Order</InspectorRowLabel>
                <InspectorRowControl>
                  <Button
                    type='button'
                    size='icon-sm'
                    variant='ghost'
                    aria-label='Move element up'
                    title='Move element up'
                    className='cursor-pointer'
                    onClick={() => onMove(-1)}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type='button'
                    size='icon-sm'
                    variant='ghost'
                    aria-label='Move element down'
                    title='Move element down'
                    className='cursor-pointer'
                    onClick={() => onMove(1)}
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type='button'
                    size='icon-sm'
                    variant='ghost'
                    aria-label='Remove element'
                    title='Remove element'
                    className='cursor-pointer text-destructive'
                    onClick={onRemove}
                  >
                    <Trash2 />
                  </Button>
                </InspectorRowControl>
              </InspectorRow>
            )}
          </InspectorSection>
          {isRoot && node.type === 'rectangle' && (
            <InspectorSection>
              <InspectorSectionTitle>Frame</InspectorSectionTitle>
              <InspectorRow>
                <InspectorRowLabel>Device</InspectorRowLabel>
                <InspectorRowControl>
                  <Select
                    value={frame ?? ''}
                    onValueChange={(value) => {
                      if (value in pageFrames && onPageChange) {
                        onPageChange(withPageFrame(page, value as PageFrame));
                      }
                    }}
                  >
                    <InspectorSelectTrigger aria-label='Page frame'>
                      {/* Only the frame's name fits beside the label. */}
                      <SelectValue
                        placeholder={
                          node.width.mode === 'fixed'
                            ? `Custom ${node.width.value}`
                            : 'Custom'
                        }
                      >
                        {frame && (
                          <span className='flex items-center gap-2'>
                            {FrameIcon && <FrameIcon className='size-4' />}
                            {frameLabels[frame]}
                          </span>
                        )}
                      </SelectValue>
                    </InspectorSelectTrigger>
                    <SelectContent className='min-w-56'>
                      {(Object.keys(pageFrames) as PageFrame[]).map((key) => {
                        const Icon = frameIcons[key];

                        return (
                          <SelectItem
                            key={key}
                            value={key}
                            className='cursor-pointer whitespace-nowrap'
                          >
                            <Icon />
                            {frameLabels[key]}
                            <span className='text-muted-foreground'>
                              {pageFrames[key].width} × {pageFrames[key].height}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </InspectorRowControl>
              </InspectorRow>
              <p className='pt-1 text-xs text-muted-foreground'>
                The frame is where the design starts. Published pages fill the
                window, and elements follow it as they are pinned.
              </p>
            </InspectorSection>
          )}
          {isRoot && pageDetails}
          {node.type === 'rectangle' && operation && (
            <InspectorSection>
              <InspectorSectionTitle>Shape</InspectorSectionTitle>
              <InspectorRow>
                <InspectorRowLabel>Operation</InspectorRowLabel>
                <InspectorRowControl>
                  <Select
                    value={operation}
                    onValueChange={(value) => {
                      const parsed = shapeOperation.safeParse(value);

                      if (parsed.success) {
                        onChange({ ...node, operation: parsed.data });
                      }
                    }}
                  >
                    <InspectorSelectTrigger aria-label='Shape operation'>
                      <SelectValue />
                    </InspectorSelectTrigger>
                    <SelectContent>
                      {shapeOperation.options.map((option) => {
                        const OptionIcon = shapeIcons[option];

                        return (
                          <SelectItem
                            key={option}
                            value={option}
                            className='cursor-pointer'
                          >
                            <OptionIcon />
                            {shapeLabels[option]}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </InspectorRowControl>
              </InspectorRow>
              <p className='pt-1 text-xs text-muted-foreground'>
                The bottom shape is the base. Ungroup to edit the shapes on
                their own again.
              </p>
            </InspectorSection>
          )}
          {!isRoot && node.position && (
            <InspectorSection>
              <InspectorSectionTitle>Position</InspectorSectionTitle>
              {(['x', 'y'] as const).map((axis) => (
                <InspectorRow key={axis}>
                  <InspectorRowLabel>{axis.toUpperCase()}</InspectorRowLabel>
                  <InspectorRowControl>
                    <NumberInput
                      aria-label={`Position ${axis.toUpperCase()}`}
                      min={-100000}
                      max={100000}
                      value={displayNumber(node.position?.[axis] ?? 0)}
                      onChange={(event) => {
                        const value = inputNumber(event.currentTarget);

                        if (value !== undefined) {
                          onChange({
                            ...node,
                            position: { ...node.position!, [axis]: value },
                          });
                        }
                      }}
                    />
                  </InspectorRowControl>
                </InspectorRow>
              ))}
              <InspectorRow>
                <InspectorRowLabel>Rotation</InspectorRowLabel>
                <InspectorRowControl>
                  <NumberInput
                    aria-label='Rotation'
                    min={-360}
                    max={360}
                    value={displayNumber(node.rotation ?? 0)}
                    onChange={(event) => {
                      const value = inputNumber(event.currentTarget);

                      if (value !== undefined) {
                        const { rotation: _rotation, ...rest } = node;
                        onChange(
                          value === 0 ? rest : { ...rest, rotation: value },
                        );
                      }
                    }}
                  />
                </InspectorRowControl>
              </InspectorRow>
              <InspectorRow>
                <InspectorRowLabel>Pin horizontally</InspectorRowLabel>
                <InspectorRowControl>
                  <Select
                    value={node.position.horizontal}
                    onValueChange={(value) => {
                      const parsed =
                        pagePosition.shape.horizontal.safeParse(value);

                      if (parsed.success) {
                        pin({
                          horizontal: parsed.data,
                          vertical: node.position!.vertical,
                        });
                      }
                    }}
                  >
                    <InspectorSelectTrigger aria-label='Pin horizontally'>
                      <SelectValue />
                    </InspectorSelectTrigger>
                    <SelectContent>
                      {horizontalPins.map(([value, label]) => (
                        <SelectItem
                          key={value}
                          value={value}
                          className='cursor-pointer'
                        >
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </InspectorRowControl>
              </InspectorRow>
              <InspectorRow>
                <InspectorRowLabel>Pin vertically</InspectorRowLabel>
                <InspectorRowControl>
                  <Select
                    value={node.position.vertical}
                    onValueChange={(value) => {
                      const parsed =
                        pagePosition.shape.vertical.safeParse(value);

                      if (parsed.success) {
                        pin({
                          horizontal: node.position!.horizontal,
                          vertical: parsed.data,
                        });
                      }
                    }}
                  >
                    <InspectorSelectTrigger aria-label='Pin vertically'>
                      <SelectValue />
                    </InspectorSelectTrigger>
                    <SelectContent>
                      {verticalPins.map(([value, label]) => (
                        <SelectItem
                          key={value}
                          value={value}
                          className='cursor-pointer'
                        >
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </InspectorRowControl>
              </InspectorRow>
            </InspectorSection>
          )}
          {!isRoot && (
            <InspectorSection>
              <InspectorSectionTitle>Size</InspectorSectionTitle>
              <InspectorRow>
                <InspectorRowLabel>Width</InspectorRowLabel>
                <InspectorRowControl>
                  <SizeInput
                    label='Width'
                    value={node.width}
                    measure={measured(node.id, 'offsetWidth')}
                    onChange={(width) => onChange({ ...node, width })}
                  />
                </InspectorRowControl>
              </InspectorRow>
              <InspectorRow>
                <InspectorRowLabel>Height</InspectorRowLabel>
                <InspectorRowControl>
                  <SizeInput
                    label='Height'
                    value={node.height}
                    measure={measured(node.id, 'offsetHeight')}
                    onChange={(height) => onChange({ ...node, height })}
                  />
                </InspectorRowControl>
              </InspectorRow>
            </InspectorSection>
          )}
          {node.type === 'rectangle' && !operation && (
            <InspectorSection>
              <InspectorSectionTitle>Layout</InspectorSectionTitle>
              <InspectorRow>
                <InspectorRowLabel>Direction</InspectorRowLabel>
                <InspectorRowControl>
                  <RadioGroup
                    aria-label='Layout direction'
                    value={node.layout.direction}
                    disabled={disabled}
                    className='flex w-full flex-nowrap gap-0.5 rounded-md bg-muted p-0.5'
                    onValueChange={(value) => {
                      const parsed =
                        pageLayout.shape.direction.safeParse(value);

                      if (!parsed.success) {
                        return;
                      }

                      if (onLayoutDirection) {
                        onLayoutDirection(parsed.data);
                      } else {
                        onChange({
                          ...node,
                          layout: { ...node.layout, direction: parsed.data },
                        });
                      }
                    }}
                  >
                    <RadioGroupItem
                      value='free'
                      aria-label='Free position'
                      title='Free position'
                      className='flex h-7 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
                    >
                      <MousePointer2 className='size-3.5' />
                    </RadioGroupItem>
                    <RadioGroupItem
                      value='vertical'
                      aria-label='Vertical'
                      title='Vertical'
                      className='flex h-7 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
                    >
                      <ArrowDown className='size-3.5' />
                    </RadioGroupItem>
                    <RadioGroupItem
                      value='horizontal'
                      aria-label='Horizontal'
                      title='Horizontal'
                      className='flex h-7 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
                    >
                      <ArrowRight className='size-3.5' />
                    </RadioGroupItem>
                  </RadioGroup>
                </InspectorRowControl>
              </InspectorRow>
              <InspectorRow>
                <InspectorRowLabel>Gap</InspectorRowLabel>
                <InspectorRowControl>
                  <SpacingInput
                    label='Gap'
                    value={node.layout.gap}
                    onChange={(gap) =>
                      onChange({ ...node, layout: { ...node.layout, gap } })
                    }
                  />
                </InspectorRowControl>
              </InspectorRow>
              <InspectorRow>
                <InspectorRowLabel>Padding</InspectorRowLabel>
                <InspectorRowControl>
                  <SpacingInput
                    label='Padding'
                    value={node.layout.padding.top}
                    onChange={(side) =>
                      onChange({
                        ...node,
                        layout: {
                          ...node.layout,
                          padding: {
                            top: side,
                            right: side,
                            bottom: side,
                            left: side,
                          },
                        },
                      })
                    }
                  />
                </InspectorRowControl>
              </InspectorRow>
            </InspectorSection>
          )}
          {node.type !== 'circle' && !operation && (
            <InspectorSection>
              <InspectorSectionTitle>Content</InspectorSectionTitle>
              {node.type === 'text' && (
                <InspectorRow>
                  <InspectorRowLabel>Style</InspectorRowLabel>
                  <InspectorRowControl>
                    <RadioGroup
                      aria-label='Text style'
                      value={node.variant}
                      disabled={disabled}
                      className='grid w-full grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5'
                      onValueChange={(value) => {
                        const parsed =
                          pageNode.options[2].shape.variant.safeParse(value);

                        if (parsed.success) {
                          onChange({ ...node, variant: parsed.data });
                        }
                      }}
                    >
                      <RadioGroupItem
                        value='heading'
                        aria-label='Heading'
                        className='h-7 cursor-pointer rounded text-xs data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
                      >
                        Heading
                      </RadioGroupItem>
                      <RadioGroupItem
                        value='paragraph'
                        aria-label='Paragraph'
                        className='h-7 cursor-pointer rounded text-xs data-[state=checked]:bg-background data-[state=checked]:shadow-sm'
                      >
                        Text
                      </RadioGroupItem>
                    </RadioGroup>
                  </InspectorRowControl>
                </InspectorRow>
              )}
              <Textarea
                aria-label={
                  node.type === 'text' ? 'Text content' : 'Shape text'
                }
                value={node.text}
                maxLength={2000}
                className='mt-1 min-h-20 text-sm'
                onChange={(event) =>
                  onChange({ ...node, text: event.target.value })
                }
              />
            </InspectorSection>
          )}
          <AppearanceInspector
            key={node.id}
            node={node}
            document={page}
            onChange={onChange}
          />
        </fieldset>
      </SidebarContent>
    </aside>
  );
}
