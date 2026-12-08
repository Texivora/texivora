import { type PageNode, pageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldLabel } from '@texivora/ui/components/field';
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
  BetweenVerticalStart,
  LayoutTemplate,
  MousePointer2,
  SquareDashed,
  Trash2,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';

const choiceClass =
  'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:text-foreground data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-sm';
const gapPixels = { small: 8, medium: 16, large: 32 };
const paddingPixels = { small: 12, medium: 24, large: 40 };
const containerSchema = pageNode.options[0];
const textSchema = pageNode.options[1];

export function ElementInspector({
  node,
  disabled,
  onChange,
  onRemove,
  onMove,
  children,
  className,
}: {
  node: PageNode;
  disabled: boolean;
  onChange: (node: PageNode) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
  children?: ReactNode;
  className?: string;
}) {
  const Icon =
    node.type === 'container'
      ? LayoutTemplate
      : node.type === 'text'
        ? Type
        : MousePointer2;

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
          {node.type}
        </h2>
        {children}
      </SidebarHeader>
      <SidebarContent>
        <fieldset disabled={disabled} className='divide-y'>
          {node.type === 'container' && (
            <section aria-label='Auto layout' className='space-y-4 p-4'>
              <h3 className='text-xs font-semibold'>Auto layout</h3>
              <div className='grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3'>
                <span className='text-xs text-muted-foreground'>Direction</span>
                <RadioGroup
                  aria-label='Layout direction'
                  value={node.layout}
                  disabled={disabled}
                  onValueChange={(value) => {
                    const parsed =
                      containerSchema.shape.layout.safeParse(value);

                    if (parsed.success) {
                      onChange({ ...node, layout: parsed.data });
                    }
                  }}
                  className='gap-0.5 rounded-lg bg-muted p-0.5'
                >
                  <RadioGroupItem
                    value='vertical'
                    aria-label='Vertical'
                    className={choiceClass}
                  >
                    <ArrowDown className='size-4' />
                  </RadioGroupItem>
                  <RadioGroupItem
                    value='horizontal'
                    aria-label='Horizontal'
                    className={choiceClass}
                  >
                    <ArrowRight className='size-4' />
                  </RadioGroupItem>
                </RadioGroup>
              </div>
              <div className='grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3'>
                <span className='flex items-center gap-2 text-xs text-muted-foreground'>
                  <BetweenVerticalStart className='size-3.5' />
                  Gap
                </span>
                <RadioGroup
                  aria-label='Gap'
                  value={node.gap}
                  disabled={disabled}
                  onValueChange={(value) => {
                    const parsed = containerSchema.shape.gap.safeParse(value);

                    if (parsed.success) {
                      onChange({ ...node, gap: parsed.data });
                    }
                  }}
                  className='gap-0.5 rounded-lg bg-muted p-0.5'
                >
                  {containerSchema.shape.gap.options.map((value) => (
                    <RadioGroupItem
                      key={value}
                      value={value}
                      aria-label={`${gapPixels[value]} px`}
                      className={choiceClass}
                    >
                      {gapPixels[value]}
                    </RadioGroupItem>
                  ))}
                </RadioGroup>
              </div>
              <div className='grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3'>
                <span className='flex items-center gap-2 text-xs text-muted-foreground'>
                  <SquareDashed className='size-3.5' />
                  Padding
                </span>
                <RadioGroup
                  aria-label='Padding'
                  value={node.padding}
                  disabled={disabled}
                  onValueChange={(value) => {
                    const parsed =
                      containerSchema.shape.padding.safeParse(value);

                    if (parsed.success) {
                      onChange({ ...node, padding: parsed.data });
                    }
                  }}
                  className='gap-0.5 rounded-lg bg-muted p-0.5'
                >
                  {containerSchema.shape.padding.options.map((value) => (
                    <RadioGroupItem
                      key={value}
                      value={value}
                      aria-label={`${paddingPixels[value]} px`}
                      className={choiceClass}
                    >
                      {paddingPixels[value]}
                    </RadioGroupItem>
                  ))}
                </RadioGroup>
              </div>
              <p className='text-[10px] text-muted-foreground'>
                Spacing in pixels
              </p>
            </section>
          )}
          {node.type === 'text' && (
            <section aria-label='Typography' className='space-y-4 p-4'>
              <h3 className='text-xs font-semibold'>Typography</h3>
              <RadioGroup
                aria-label='Text style'
                value={node.variant}
                disabled={disabled}
                onValueChange={(value) => {
                  const parsed = textSchema.shape.variant.safeParse(value);

                  if (parsed.success) {
                    onChange({ ...node, variant: parsed.data });
                  }
                }}
                className='gap-0.5 rounded-lg bg-muted p-0.5'
              >
                <RadioGroupItem
                  value='heading'
                  aria-label='Heading'
                  className={choiceClass}
                >
                  <span className='font-semibold'>H</span>Heading
                </RadioGroupItem>
                <RadioGroupItem
                  value='paragraph'
                  aria-label='Paragraph'
                  className={choiceClass}
                >
                  <span>¶</span>Paragraph
                </RadioGroupItem>
              </RadioGroup>
              <Field className='gap-2'>
                <FieldLabel
                  htmlFor='element-text'
                  className='text-xs font-normal text-muted-foreground'
                >
                  Text content
                </FieldLabel>
                <Textarea
                  id='element-text'
                  value={node.text}
                  maxLength={2000}
                  className='min-h-28 resize-y text-sm'
                  onChange={(event) =>
                    onChange({ ...node, text: event.target.value })
                  }
                />
              </Field>
            </section>
          )}
          {node.type === 'button' && (
            <section aria-label='Button content' className='space-y-4 p-4'>
              <h3 className='text-xs font-semibold'>Content</h3>
              <Field className='gap-2'>
                <FieldLabel
                  htmlFor='button-label'
                  className='text-xs font-normal text-muted-foreground'
                >
                  Button label
                </FieldLabel>
                <Input
                  id='button-label'
                  value={node.label}
                  maxLength={120}
                  className='h-8 bg-muted/50 text-xs shadow-none'
                  onChange={(event) =>
                    onChange({ ...node, label: event.target.value })
                  }
                />
              </Field>
            </section>
          )}
          {node.parentId !== null && (
            <section aria-label='Layer actions' className='space-y-3 p-4'>
              <h3 className='text-xs font-semibold'>Layer</h3>
              <div className='flex items-center gap-1'>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label='Move element up'
                  title='Move element up'
                  className='cursor-pointer'
                  onClick={() => onMove(-1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label='Move element down'
                  title='Move element down'
                  className='cursor-pointer'
                  onClick={() => onMove(1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label='Remove element'
                  title='Remove element'
                  className='ml-auto cursor-pointer text-muted-foreground hover:text-destructive'
                  onClick={onRemove}
                >
                  <Trash2 />
                </Button>
              </div>
            </section>
          )}
        </fieldset>
      </SidebarContent>
    </aside>
  );
}
