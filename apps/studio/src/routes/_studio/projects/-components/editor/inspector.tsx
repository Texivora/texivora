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
  SelectTrigger,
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
import { shapeLabels } from '../../-utils/shapes';
import { AlignmentBar } from './alignment';
import { AppearanceInspector } from './appearance';
import type { SelectionAction } from './canvas/menu';
import { InspectorRow } from './inspector-row';
import { InspectorSection } from './inspector-section';
import { nodeIcon, shapeIcons } from './node-icons';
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
          <InspectorSection title='Layer'>
            <InspectorRow label='Name'>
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
            </InspectorRow>
            {!isRoot && (
              <InspectorRow label='Order'>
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
              </InspectorRow>
            )}
          </InspectorSection>
          {isRoot && node.type === 'rectangle' && (
            <InspectorSection title='Frame'>
              <InspectorRow label='Device'>
                <Select
                  value={frame ?? ''}
                  onValueChange={(value) => {
                    if (value in pageFrames && onPageChange) {
                      onPageChange(withPageFrame(page, value as PageFrame));
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label='Page frame'
                    size='sm'
                    className='w-full cursor-pointer text-xs'
                  >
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
                  </SelectTrigger>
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
              </InspectorRow>
              <p className='pt-1 text-xs text-muted-foreground'>
                The frame is where the design starts. Published pages fill the
                window, and elements follow it as they are pinned.
              </p>
            </InspectorSection>
          )}
          {isRoot && pageDetails}
          {node.type === 'rectangle' && operation && (
            <InspectorSection title='Shape'>
              <InspectorRow label='Operation'>
                <Select
                  value={operation}
                  onValueChange={(value) => {
                    const parsed = shapeOperation.safeParse(value);

                    if (parsed.success) {
                      onChange({ ...node, operation: parsed.data });
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label='Shape operation'
                    size='sm'
                    className='w-full cursor-pointer text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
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
              </InspectorRow>
              <p className='pt-1 text-xs text-muted-foreground'>
                The bottom shape is the base. Ungroup to edit the shapes on
                their own again.
              </p>
            </InspectorSection>
          )}
          {!isRoot && node.position && (
            <InspectorSection title='Position'>
              {(['x', 'y'] as const).map((axis) => (
                <InspectorRow key={axis} label={axis.toUpperCase()}>
                  <Input
                    aria-label={`Position ${axis.toUpperCase()}`}
                    type='number'
                    min={-100000}
                    max={100000}
                    step='any'
                    value={displayNumber(node.position?.[axis] ?? 0)}
                    className='h-8 bg-muted/60 text-xs'
                    onChange={(event) => {
                      const value = event.target.valueAsNumber;

                      if (
                        Number.isFinite(value) &&
                        value >= -100000 &&
                        value <= 100000
                      ) {
                        onChange({
                          ...node,
                          position: { ...node.position!, [axis]: value },
                        });
                      }
                    }}
                  />
                </InspectorRow>
              ))}
              <InspectorRow label='Rotation'>
                <Input
                  aria-label='Rotation'
                  type='number'
                  min={-360}
                  max={360}
                  step='any'
                  value={displayNumber(node.rotation ?? 0)}
                  className='h-8 bg-muted/60 text-xs'
                  onChange={(event) => {
                    const value = event.target.valueAsNumber;

                    if (Number.isFinite(value) && Math.abs(value) <= 360) {
                      const { rotation: _rotation, ...rest } = node;
                      onChange(
                        value === 0 ? rest : { ...rest, rotation: value },
                      );
                    }
                  }}
                />
              </InspectorRow>
              <InspectorRow label='Pin horizontally'>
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
                  <SelectTrigger
                    aria-label='Pin horizontally'
                    size='sm'
                    className='w-full cursor-pointer text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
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
              </InspectorRow>
              <InspectorRow label='Pin vertically'>
                <Select
                  value={node.position.vertical}
                  onValueChange={(value) => {
                    const parsed = pagePosition.shape.vertical.safeParse(value);

                    if (parsed.success) {
                      pin({
                        horizontal: node.position!.horizontal,
                        vertical: parsed.data,
                      });
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label='Pin vertically'
                    size='sm'
                    className='w-full cursor-pointer text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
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
              </InspectorRow>
            </InspectorSection>
          )}
          {!isRoot && (
            <InspectorSection title='Size'>
              <InspectorRow label='Width'>
                <SizeInput
                  label='Width'
                  value={node.width}
                  measure={measured(node.id, 'offsetWidth')}
                  onChange={(width) => onChange({ ...node, width })}
                />
              </InspectorRow>
              <InspectorRow label='Height'>
                <SizeInput
                  label='Height'
                  value={node.height}
                  measure={measured(node.id, 'offsetHeight')}
                  onChange={(height) => onChange({ ...node, height })}
                />
              </InspectorRow>
            </InspectorSection>
          )}
          {node.type === 'rectangle' && !operation && (
            <InspectorSection title='Layout'>
              <InspectorRow label='Direction'>
                <RadioGroup
                  aria-label='Layout direction'
                  value={node.layout.direction}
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
              </InspectorRow>
              <InspectorRow label='Gap'>
                <SpacingInput
                  label='Gap'
                  value={node.layout.gap}
                  onChange={(gap) =>
                    onChange({ ...node, layout: { ...node.layout, gap } })
                  }
                />
              </InspectorRow>
              <InspectorRow label='Padding'>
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
              </InspectorRow>
            </InspectorSection>
          )}
          {node.type !== 'circle' && !operation && (
            <InspectorSection title='Content'>
              {node.type === 'text' && (
                <InspectorRow label='Style'>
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
