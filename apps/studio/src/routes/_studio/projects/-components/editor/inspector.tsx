import type { PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Textarea } from '@texivora/ui/components/textarea';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';

export function ElementInspector({
  node,
  disabled,
  onChange,
  onRemove,
  onMove,
}: {
  node: PageNode;
  disabled: boolean;
  onChange: (node: PageNode) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  return (
    <aside
      aria-label='Element inspector'
      className='space-y-5 overflow-y-auto border-t bg-card p-4 lg:border-t-0 lg:border-l'
    >
      <h2 className='text-sm font-semibold'>Element</h2>
      <p className='text-xs text-muted-foreground capitalize'>{node.type}</p>
      <fieldset disabled={disabled} className='space-y-4'>
        {node.type === 'text' && (
          <>
            <Field>
              <FieldLabel htmlFor='element-text'>Text content</FieldLabel>
              <Textarea
                id='element-text'
                value={node.text}
                maxLength={2000}
                onChange={(event) =>
                  onChange({ ...node, text: event.target.value })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor='text-style'>Text style</FieldLabel>
              <Select
                value={node.variant}
                onValueChange={(value) => {
                  if (value === 'heading' || value === 'paragraph') {
                    onChange({ ...node, variant: value });
                  }
                }}
              >
                <SelectTrigger id='text-style'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='heading'>Heading</SelectItem>
                  <SelectItem value='paragraph'>Paragraph</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
        {node.type === 'button' && (
          <Field>
            <FieldLabel htmlFor='button-label'>Button label</FieldLabel>
            <Input
              id='button-label'
              value={node.label}
              maxLength={120}
              onChange={(event) =>
                onChange({ ...node, label: event.target.value })
              }
            />
          </Field>
        )}
        {node.type === 'container' && (
          <>
            <Field>
              <FieldLabel htmlFor='container-layout'>Layout</FieldLabel>
              <Select
                value={node.layout}
                onValueChange={(value) => {
                  if (value === 'vertical' || value === 'horizontal') {
                    onChange({ ...node, layout: value });
                  }
                }}
              >
                <SelectTrigger id='container-layout'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='vertical'>Vertical</SelectItem>
                  <SelectItem value='horizontal'>Horizontal</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor='container-gap'>Gap</FieldLabel>
              <Select
                value={node.gap}
                onValueChange={(value) => {
                  if (
                    value === 'small' ||
                    value === 'medium' ||
                    value === 'large'
                  ) {
                    onChange({ ...node, gap: value });
                  }
                }}
              >
                <SelectTrigger id='container-gap'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['small', 'medium', 'large'].map((value) => (
                    <SelectItem
                      key={value}
                      value={value}
                      className='capitalize'
                    >
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor='container-padding'>Padding</FieldLabel>
              <Select
                value={node.padding}
                onValueChange={(value) => {
                  if (
                    value === 'small' ||
                    value === 'medium' ||
                    value === 'large'
                  ) {
                    onChange({ ...node, padding: value });
                  }
                }}
              >
                <SelectTrigger id='container-padding'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['small', 'medium', 'large'].map((value) => (
                    <SelectItem
                      key={value}
                      value={value}
                      className='capitalize'
                    >
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
        {node.parentId !== null && (
          <div className='flex gap-2'>
            <Button
              type='button'
              variant='outline'
              size='icon-sm'
              aria-label='Move element up'
              className='cursor-pointer'
              onClick={() => onMove(-1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type='button'
              variant='outline'
              size='icon-sm'
              aria-label='Move element down'
              className='cursor-pointer'
              onClick={() => onMove(1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type='button'
              variant='destructive'
              size='icon-sm'
              aria-label='Remove element'
              className='ml-auto cursor-pointer'
              onClick={onRemove}
            >
              <Trash2 />
            </Button>
          </div>
        )}
      </fieldset>
    </aside>
  );
}
