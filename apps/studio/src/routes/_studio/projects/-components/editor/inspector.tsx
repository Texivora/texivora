import {
  type PageDocument,
  type PageLayout,
  type PageNode,
  pageLayout,
  pageNode,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  RadioGroup,
  RadioGroupItem,
} from '@texivora/ui/components/radio-group';
import { SidebarContent, SidebarHeader } from '@texivora/ui/components/sidebar';
import { Textarea } from '@texivora/ui/components/textarea';
import { cn } from '@texivora/ui/lib/utils';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Circle,
  MousePointer2,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { AppearanceInspector } from './appearance';
import { SizeInput, SpacingInput } from './size';

/** The rendered size of an element on the canvas, in logical pixels. */
function measured(id: string, axis: 'offsetWidth' | 'offsetHeight') {
  return () =>
    document.querySelector<HTMLElement>(
      `[data-element-id="${CSS.escape(id)}"]`,
    )?.[axis] ?? 100;
}

export function ElementInspector({
  node,
  document: page,
  disabled,
  onChange,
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
  onChange: (node: PageNode) => void;
  /** Changes a rectangle's layout direction, placing or freeing its children. */
  onLayoutDirection?: (direction: PageLayout['direction']) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  /** Page-level fields, shown when the page itself is selected. */
  pageDetails?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const Icon =
    node.type === 'rectangle' ? Square : node.type === 'circle' ? Circle : Type;

  return (
    <aside
      aria-label='Element inspector'
      className={cn(
        'flex min-h-0 flex-col overflow-y-auto border-t bg-card text-sm lg:border-t-0 lg:border-l',
        className,
      )}
    >
      <SidebarHeader className='sticky top-0 z-10 h-12 flex-row items-center gap-2 border-b bg-card px-4'>
        <Icon className='size-4 text-muted-foreground' />
        <h2 className='mr-auto text-xs font-semibold capitalize'>
          {node.parentId === null ? 'Page' : node.type}
        </h2>
        {children}
      </SidebarHeader>
      <SidebarContent className='pb-24'>
        <fieldset disabled={disabled} className='divide-y'>
          <section className='p-4'>
            <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
              Layer name
              <Input
                aria-label='Layer name'
                key={node.id}
                defaultValue={node.name ?? ''}
                placeholder={
                  node.type === 'rectangle' && node.isGroup
                    ? 'Group'
                    : node.type
                }
                maxLength={100}
                onBlur={(event) => {
                  const name = event.target.value.trim();
                  onChange({ ...node, name: name || undefined });
                }}
              />
            </FieldLabel>
          </section>
          {node.parentId === null && pageDetails}
          {node.parentId !== null && (
            <section className='flex items-center gap-2 p-4' aria-label='Layer'>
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
                className='ml-auto cursor-pointer text-destructive'
                onClick={onRemove}
              >
                <Trash2 />
              </Button>
            </section>
          )}
          <section className='space-y-3 p-4' aria-label='Geometry'>
            <h3 className='text-xs font-semibold'>Position and size</h3>
            {node.parentId === null && node.type === 'rectangle' && (
              <RadioGroup
                aria-label='Page height mode'
                value={node.height.mode === 'hug' ? 'content' : 'fixed'}
                onValueChange={(value) => {
                  const { height } = node;
                  const base =
                    height.mode === 'fixed'
                      ? height.value
                      : height.min || measured(node.id, 'offsetHeight')();

                  if (value === 'content') {
                    onChange({ ...node, height: { mode: 'hug', min: base } });
                  } else if (value === 'fixed') {
                    onChange({
                      ...node,
                      height: { mode: 'fixed', value: base },
                    });
                  }
                }}
              >
                <RadioGroupItem
                  value='content'
                  className='cursor-pointer rounded-md p-2 text-xs data-[state=checked]:bg-muted'
                >
                  Grow with content
                </RadioGroupItem>
                <RadioGroupItem
                  value='fixed'
                  className='cursor-pointer rounded-md p-2 text-xs data-[state=checked]:bg-muted'
                >
                  Fixed height
                </RadioGroupItem>
              </RadioGroup>
            )}
            {node.position && (
              <div className='grid grid-cols-2 gap-2'>
                {(['x', 'y'] as const).map((axis) => (
                  <FieldLabel
                    key={axis}
                    className='flex-col items-stretch gap-1 text-xs text-muted-foreground'
                  >
                    <span className='uppercase'>{axis}</span>
                    <Input
                      aria-label={`Position ${axis.toUpperCase()}`}
                      type='number'
                      min={0}
                      max={100000}
                      step='any'
                      value={node.position?.[axis] ?? 0}
                      className='h-8 bg-muted/60 text-xs'
                      onChange={(event) => {
                        const value = event.target.valueAsNumber;

                        if (
                          Number.isFinite(value) &&
                          value >= 0 &&
                          value <= 100000
                        ) {
                          onChange({
                            ...node,
                            position: { ...node.position!, [axis]: value },
                          });
                        }
                      }}
                    />
                  </FieldLabel>
                ))}
              </div>
            )}
            <div className='grid grid-cols-2 gap-2'>
              <FieldLabel className='flex-col items-stretch gap-1 text-xs text-muted-foreground'>
                Width
                <SizeInput
                  label='Width'
                  value={node.width}
                  measure={measured(node.id, 'offsetWidth')}
                  onChange={(width) => onChange({ ...node, width })}
                />
              </FieldLabel>
              <FieldLabel className='flex-col items-stretch gap-1 text-xs text-muted-foreground'>
                Height
                <SizeInput
                  label='Height'
                  value={node.height}
                  measure={measured(node.id, 'offsetHeight')}
                  onChange={(height) => onChange({ ...node, height })}
                />
              </FieldLabel>
            </div>
          </section>
          {node.type === 'rectangle' && (
            <section aria-label='Layout' className='space-y-3 p-4'>
              <h3 className='text-xs font-semibold'>Layout</h3>
              <RadioGroup
                aria-label='Layout direction'
                value={node.layout.direction}
                disabled={disabled}
                className='flex-nowrap gap-1 rounded-lg bg-muted p-1'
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
                  className='flex h-8 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background'
                >
                  <MousePointer2 className='size-4' />
                </RadioGroupItem>
                <RadioGroupItem
                  value='vertical'
                  aria-label='Vertical'
                  className='flex h-8 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background'
                >
                  <ArrowDown className='size-4' />
                </RadioGroupItem>
                <RadioGroupItem
                  value='horizontal'
                  aria-label='Horizontal'
                  className='flex h-8 flex-1 cursor-pointer items-center justify-center rounded data-[state=checked]:bg-background'
                >
                  <ArrowRight className='size-4' />
                </RadioGroupItem>
              </RadioGroup>
              <FieldLabel className='grid grid-cols-[4rem_1fr] items-center gap-2 text-xs text-muted-foreground'>
                Gap
                <SpacingInput
                  label='Gap'
                  value={node.layout.gap}
                  onChange={(gap) =>
                    onChange({ ...node, layout: { ...node.layout, gap } })
                  }
                />
              </FieldLabel>
              <FieldLabel className='grid grid-cols-[4rem_1fr] items-center gap-2 text-xs text-muted-foreground'>
                Padding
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
              </FieldLabel>
            </section>
          )}
          {node.type !== 'circle' && (
            <section aria-label='Content' className='space-y-3 p-4'>
              <h3 className='text-xs font-semibold'>Content</h3>
              {node.type === 'text' && (
                <RadioGroup
                  aria-label='Text style'
                  value={node.variant}
                  disabled={disabled}
                  className='grid grid-cols-2 gap-1 rounded-lg bg-muted p-1'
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
                    className='cursor-pointer rounded p-2 text-xs data-[state=checked]:bg-background'
                  >
                    H Heading
                  </RadioGroupItem>
                  <RadioGroupItem
                    value='paragraph'
                    aria-label='Paragraph'
                    className='cursor-pointer rounded p-2 text-xs data-[state=checked]:bg-background'
                  >
                    ¶ Paragraph
                  </RadioGroupItem>
                </RadioGroup>
              )}
              <Textarea
                aria-label={
                  node.type === 'text' ? 'Text content' : 'Shape text'
                }
                value={node.text}
                maxLength={2000}
                className='min-h-24 text-sm'
                onChange={(event) =>
                  onChange({ ...node, text: event.target.value })
                }
              />
            </section>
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
