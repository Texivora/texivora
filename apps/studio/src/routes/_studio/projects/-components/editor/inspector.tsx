import {
  anchoredPosition,
  type PageDocument,
  type PageFrame,
  type PageLayout,
  type PageNode,
  type PagePosition,
  type PageSize,
  pageFrame,
  pageFrames,
  pageNode,
  pagePosition,
  shapeOperation,
  withoutPosition,
  withPageFrame,
} from '@texivora/kernel';
import type { Query } from '@texivora/queries';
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
import { Switch } from '@texivora/ui/components/switch';
import { Textarea } from '@texivora/ui/components/textarea';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Laptop,
  type LucideIcon,
  Monitor,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { displayNumber, placeInFree, snappedBox } from '../../-utils/layers';
import { inputNumber } from '../../-utils/number-input';
import { shapeLabels } from '../../-utils/shapes';
import type { SavedElement } from '../../-utils/tokens';
import { AlignmentBar } from './alignment';
import { AppearanceInspector } from './appearance';
import type { SelectionAction } from './canvas/menu';
import { ListSection } from './collections/list-section';
import { ElementLimits } from './element-limits';
import { IconInspector } from './icon-inspector';
import { ImageInspector } from './image-inspector';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { InspectorSelectTrigger } from './inspector-select-trigger';
import { LayoutInspector } from './layout-inspector';
import { nodeIcon, shapeIcons } from './node-icons';
import { NumberInput } from './number-input';
import { OverrideMarker } from './override-marker';
import { SizeInput } from './size';
import { StickyRows } from './sticky-rows';
import { TextContent } from './text-content';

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

/**
 * The sizing modes that mean something for an element: fill only for
 * children flowing in a stack, and hug only for elements with content to fit.
 */
function sizeModes(node: PageNode, page: PageDocument): PageSize['mode'][] {
  const parent = page.nodes.find((item) => item.id === node.parentId);
  const flowing =
    parent?.type === 'rectangle' &&
    parent.layout.direction !== 'free' &&
    !node.position;

  return [
    'fixed',
    'relative',
    ...(flowing ? (['fill'] as const) : []),
    ...(node.type !== 'circle' && node.type !== 'icon'
      ? (['hug'] as const)
      : []),
  ];
}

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

/** A page's Adapt automatically switch. */
export type PageAdapting = { on: boolean; onChange: (on: boolean) => void };

/** Hiding an element in the size class being edited. */
export type ElementVisibility = {
  hidden: boolean;
  /** What the button does, such as Hide on Phone. */
  label: string;
  /** Whether a class other than the base is being edited. */
  sizeClass: boolean;
  onToggle: () => void;
};

export function ElementInspector({
  node,
  document: page,
  savedElement,
  disabled,
  arrangeable = 0,
  onAction,
  onChange,
  onPageChange,
  onListQueryChange,
  onLayoutDirection,
  onStretch,
  onMove,
  onRemove,
  visibility,
  adapt,
  pageDetails,
  children,
  className,
}: {
  node: PageNode;
  /** The page the element belongs to. */
  document: PageDocument;
  savedElement: SavedElement;
  disabled: boolean;
  /** How many selected elements alignment can move. */
  arrangeable?: number;
  onAction?: ((action: SelectionAction) => void) | undefined;
  onChange: (node: PageNode) => void;
  /** Replaces the whole page, as switching its frame does. */
  onPageChange?: (document: PageDocument) => void;
  onListQueryChange: (id: string, query: Query, onSaved: () => void) => void;
  /** Changes a rectangle's layout direction, placing or freeing its children. */
  onLayoutDirection?: (direction: PageLayout['direction']) => void;
  onStretch?: (stretch: boolean) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  /**
   * Hides or shows the element in the size class being edited. The page
   * frame is the base design's, so it is only offered in the base.
   */
  visibility?: ElementVisibility | undefined;
  /** Whether the page adapts to narrower screens on its own, and its switch. */
  adapt?: PageAdapting | undefined;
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
  const parent = page.nodes.find((item) => item.id === node.parentId);
  // Children of a stack flow unless they are taken out of it.
  const inStack =
    parent?.type === 'rectangle' && parent.layout.direction !== 'free';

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
        'flex min-h-0 min-w-0 flex-col overflow-x-hidden overflow-y-auto border-t bg-card text-sm pane-wide:border-t-0 pane-wide:border-l',
        className,
      )}
    >
      <SidebarHeader className='sticky top-0 z-10 h-12 flex-row items-center gap-2 border-b bg-card px-4'>
        <Icon className='size-4 text-muted-foreground' />
        <h2 className='mr-auto text-xs font-semibold capitalize'>
          {isRoot ? 'Page' : operation ? 'Combined shape' : node.type}
        </h2>
        <ElementLimits node={node} />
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
                  {visibility && (
                    <Button
                      type='button'
                      size='icon-sm'
                      variant='ghost'
                      aria-label={visibility.label}
                      title={visibility.label}
                      aria-pressed={visibility.hidden}
                      className='cursor-pointer'
                      onClick={visibility.onToggle}
                    >
                      {visibility.hidden ? <EyeOff /> : <Eye />}
                    </Button>
                  )}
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
          {isRoot && adapt && (
            <InspectorSection>
              <InspectorSectionTitle>Responsive</InspectorSectionTitle>
              <InspectorRow>
                <InspectorRowLabel>Adapt automatically</InspectorRowLabel>
                <InspectorRowControl>
                  <Switch
                    aria-label='Adapt automatically'
                    checked={adapt.on}
                    onCheckedChange={adapt.onChange}
                  />
                </InspectorRowControl>
              </InspectorRow>
              <p className='text-xs text-muted-foreground'>
                {adapt.on
                  ? 'Rows stack on phones, wide elements fit the screen, and large text and spacing shrink. Changes you make on Tablet or Phone win.'
                  : 'Tablets and phones show this page as designed, scaled to fit, plus any changes you make there.'}
              </p>
            </InspectorSection>
          )}
          {isRoot && node.type === 'rectangle' && !visibility?.sizeClass && (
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
          {!isRoot && (node.position || inStack) && (
            <InspectorSection>
              <div className='flex items-center'>
                <InspectorSectionTitle>Position</InspectorSectionTitle>
                <OverrideMarker group='position' />
              </div>
              {inStack && (
                <InspectorRow>
                  <InspectorRowLabel>Absolute position</InspectorRowLabel>
                  <InspectorRowControl>
                    <Switch
                      aria-label='Absolute position'
                      checked={!!node.position}
                      disabled={disabled}
                      onCheckedChange={(checked) => {
                        if (!checked) {
                          onChange(withoutPosition(node));

                          return;
                        }

                        // It stays where it is, pinned top left, and its
                        // siblings close the gap it leaves.
                        const placed = placedBox(node.id);

                        if (placed) {
                          onChange(
                            placeInFree(
                              withoutPosition(node),
                              placed.box,
                              placed.parent,
                            ),
                          );
                        }
                      }}
                    />
                  </InspectorRowControl>
                </InspectorRow>
              )}
              {inStack && !node.position && (
                <StickyRows node={node} document={page} onChange={onChange} />
              )}
              {node.position && (
                <>
                  {(['x', 'y'] as const).map((axis) => (
                    <InspectorRow key={axis}>
                      <InspectorRowLabel>
                        {axis.toUpperCase()}
                      </InspectorRowLabel>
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
                </>
              )}
            </InspectorSection>
          )}
          {!isRoot && (
            <InspectorSection>
              <div className='flex items-center'>
                <InspectorSectionTitle>Size</InspectorSectionTitle>
                <OverrideMarker group='size' />
              </div>
              <InspectorRow>
                <InspectorRowLabel>Width</InspectorRowLabel>
                <InspectorRowControl>
                  <SizeInput
                    label='Width'
                    value={node.width}
                    offered={sizeModes(node, page)}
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
                    offered={sizeModes(node, page)}
                    measure={measured(node.id, 'offsetHeight')}
                    onChange={(height) => onChange({ ...node, height })}
                  />
                </InspectorRowControl>
              </InspectorRow>
            </InspectorSection>
          )}
          {node.type === 'rectangle' && node.list && (
            <ListSection
              key={`list-${node.id}`}
              node={node}
              document={page}
              onChange={onChange}
              onPageChange={onPageChange}
              onQueryChange={onListQueryChange}
            />
          )}
          {node.type === 'rectangle' && !operation && (
            <LayoutInspector
              // Each element starts with its own padding mode. Siblings use
              // the bare ID as their key.
              key={`layout-${node.id}`}
              node={node}
              disabled={disabled}
              onChange={onChange}
              onLayoutDirection={onLayoutDirection}
              onStretch={onStretch}
            />
          )}
          {node.type === 'image' && (
            <ImageInspector
              node={node}
              disabled={disabled}
              onChange={onChange}
            />
          )}
          {node.type === 'icon' && (
            <IconInspector
              node={node}
              disabled={disabled}
              onChange={onChange}
            />
          )}
          {(node.type === 'text' || node.type === 'rectangle') &&
            !operation && (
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
                <TextContent node={node} onChange={onChange} />
              </InspectorSection>
            )}
          <AppearanceInspector
            key={node.id}
            node={node}
            document={page}
            savedElement={savedElement}
            onChange={onChange}
          />
        </fieldset>
      </SidebarContent>
    </aside>
  );
}
