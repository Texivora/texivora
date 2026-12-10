import { type PageNode, pageNode } from '@texivora/kernel';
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
import { LengthInput } from './length';

export function ElementInspector({
  node,
  disabled,
  onChange,
  onMove,
  onRemove,
  pageDetails,
  children,
  className,
}: {
  node: PageNode;
  disabled: boolean;
  onChange: (node: PageNode) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  /** Page-level fields, shown when the page itself is selected. */
  pageDetails?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const Icon =
    node.type === 'rectangle' ? Square : node.type === 'circle' ? Circle : Type;
  const rectangle = pageNode.options[0];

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
                value={node.sizing ?? 'fixed'}
                onValueChange={(value) => {
                  if (value === 'fixed' || value === 'content') {
                    onChange({ ...node, sizing: value });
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
            {node.parentId !== null && (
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
                      value={node[axis]}
                      className='h-8 bg-muted/60 text-xs'
                      onChange={(event) => {
                        const value = event.target.valueAsNumber;

                        if (
                          Number.isFinite(value) &&
                          value >= 0 &&
                          value <= 100000
                        ) {
                          onChange({ ...node, [axis]: value });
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
                <LengthInput
                  label='Width'
                  positive
                  value={node.width}
                  onChange={(width) => onChange({ ...node, width })}
                />
              </FieldLabel>
              <FieldLabel className='flex-col items-stretch gap-1 text-xs text-muted-foreground'>
                Height
                <LengthInput
                  label='Height'
                  positive
                  value={node.height}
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
                value={node.layout}
                disabled={disabled}
                className='flex-nowrap gap-1 rounded-lg bg-muted p-1'
                onValueChange={(value) => {
                  const parsed = rectangle.shape.layout.safeParse(value);

                  if (parsed.success) {
                    onChange({ ...node, layout: parsed.data });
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
                <LengthInput
                  label='Gap'
                  value={node.gap}
                  onChange={(gap) => onChange({ ...node, gap })}
                />
              </FieldLabel>
              <FieldLabel className='grid grid-cols-[4rem_1fr] items-center gap-2 text-xs text-muted-foreground'>
                Padding
                <LengthInput
                  label='Padding'
                  value={node.padding}
                  onChange={(padding) => onChange({ ...node, padding })}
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
          <AppearanceInspector key={node.id} node={node} onChange={onChange} />
        </fieldset>
      </SidebarContent>
    </aside>
  );
}
