import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import {
  actionLink,
  linkAction,
  type PageDocument,
  type PageNode,
  pageAppearance,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { useState } from 'react';
import { pagesQueryOptions } from '../../-utils/pages';

export function AppearanceInspector({
  node,
  document,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (node: PageNode) => void;
}) {
  const { projectId } = useParams({ strict: false });
  const pages = useQuery({
    ...pagesQueryOptions(projectId ?? ''),
    enabled: !!projectId,
  });
  const [actionType, setActionType] = useState(
    node.action?.type === 'navigate' ? 'page' : node.action ? 'url' : 'none',
  );
  const [error, setError] = useState('');

  function appearance(value: NonNullable<PageNode['appearance']>) {
    onChange({ ...node, appearance: { ...node.appearance, ...value } });
  }

  return (
    <>
      <section className='space-y-3 p-4' aria-label='Appearance'>
        <h3 className='text-xs font-semibold'>Appearance</h3>
        <FieldLabel className='grid grid-cols-[1fr_5rem] text-xs'>
          Fill
          <Input
            type='color'
            aria-label='Fill color'
            className='h-8 cursor-pointer p-1'
            value={
              node.appearance?.fill === 'transparent'
                ? '#ffffff'
                : (node.appearance?.fill ??
                  (node.parentId === null
                    ? '#ffffff'
                    : node.type === 'text'
                      ? '#ffffff'
                      : '#e2e8f0'))
            }
            onChange={(event) => appearance({ fill: event.target.value })}
          />
        </FieldLabel>
        <Button
          variant='link'
          size='xs'
          type='button'
          className='cursor-pointer text-xs text-muted-foreground underline'
          onClick={() => appearance({ fill: 'transparent' })}
        >
          Remove fill
        </Button>
        <FieldLabel className='grid grid-cols-[1fr_5rem] text-xs'>
          Text color
          <Input
            type='color'
            aria-label='Text color'
            className='h-8 cursor-pointer p-1'
            value={node.appearance?.color ?? '#0f172a'}
            onChange={(event) => appearance({ color: event.target.value })}
          />
        </FieldLabel>
        <div className='grid grid-cols-2 gap-2'>
          <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
            Corner radius
            <Input
              type='number'
              min={0}
              max={10000}
              value={node.appearance?.radius ?? 0}
              aria-label='Corner radius'
              onChange={(event) => {
                const radius = event.target.valueAsNumber;

                if (Number.isFinite(radius) && radius >= 0 && radius <= 10000) {
                  appearance({ radius });
                }
              }}
            />
          </FieldLabel>
          <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
            Opacity
            <Input
              type='number'
              min={0}
              max={100}
              value={Math.round((node.appearance?.opacity ?? 1) * 100)}
              aria-label='Opacity'
              onChange={(event) => {
                const value = event.target.valueAsNumber;

                if (Number.isFinite(value) && value >= 0 && value <= 100) {
                  appearance({ opacity: value / 100 });
                }
              }}
            />
          </FieldLabel>
          <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
            Border width
            <Input
              type='number'
              min={0}
              max={100}
              value={node.appearance?.borderWidth ?? 0}
              aria-label='Border width'
              onChange={(event) => {
                const borderWidth = event.target.valueAsNumber;

                if (
                  Number.isFinite(borderWidth) &&
                  borderWidth >= 0 &&
                  borderWidth <= 100
                ) {
                  appearance({ borderWidth });
                }
              }}
            />
          </FieldLabel>
          <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
            Border color
            <Input
              type='color'
              aria-label='Border color'
              value={node.appearance?.borderColor ?? '#0f172a'}
              className='cursor-pointer p-1'
              onChange={(event) =>
                appearance({ borderColor: event.target.value })
              }
            />
          </FieldLabel>
        </div>
      </section>
      {node.type !== 'circle' && (
        <section className='space-y-3 p-4' aria-label='Typography'>
          <h3 className='text-xs font-semibold'>Typography</h3>
          <Select
            value={node.appearance?.fontFamily ?? 'sans-serif'}
            onValueChange={(value) => {
              const parsed = pageAppearance.shape.fontFamily.safeParse(value);

              if (parsed.success) {
                appearance({ fontFamily: parsed.data });
              }
            }}
          >
            <SelectTrigger aria-label='Font family'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className='z-100'>
              {pageAppearance.shape.fontFamily.unwrap().options.map((font) => (
                <SelectItem
                  key={font}
                  value={font}
                  style={{ fontFamily: font }}
                >
                  {font}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className='grid grid-cols-2 gap-2'>
            <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
              Font size
              <Input
                type='number'
                aria-label='Font size'
                min={1}
                max={1000}
                value={
                  node.appearance?.fontSize ??
                  (node.type === 'text' && node.variant === 'heading' ? 32 : 16)
                }
                onChange={(event) => {
                  const fontSize = event.target.valueAsNumber;

                  if (
                    Number.isFinite(fontSize) &&
                    fontSize >= 1 &&
                    fontSize <= 1000
                  ) {
                    appearance({ fontSize });
                  }
                }}
              />
            </FieldLabel>
            <FieldLabel className='flex-col items-stretch gap-1 text-xs'>
              Line height
              <Input
                type='number'
                aria-label='Line height'
                step={0.1}
                min={0.5}
                max={5}
                value={node.appearance?.lineHeight ?? 1.5}
                onChange={(event) => {
                  const lineHeight = event.target.valueAsNumber;

                  if (
                    Number.isFinite(lineHeight) &&
                    lineHeight >= 0.5 &&
                    lineHeight <= 5
                  ) {
                    appearance({ lineHeight });
                  }
                }}
              />
            </FieldLabel>
          </div>
          <Select
            value={node.appearance?.fontWeight ?? '400'}
            onValueChange={(value) => {
              const parsed = pageAppearance.shape.fontWeight.safeParse(value);

              if (parsed.success) {
                appearance({ fontWeight: parsed.data });
              }
            }}
          >
            <SelectTrigger aria-label='Font weight'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className='z-100'>
              {pageAppearance.shape.fontWeight
                .unwrap()
                .options.map((weight) => (
                  <SelectItem key={weight} value={weight}>
                    {weight}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Select
            value={node.appearance?.textAlign ?? 'left'}
            onValueChange={(value) => {
              const parsed = pageAppearance.shape.textAlign.safeParse(value);

              if (parsed.success) {
                appearance({ textAlign: parsed.data });
              }
            }}
          >
            <SelectTrigger aria-label='Text alignment'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className='z-100'>
              {pageAppearance.shape.textAlign.unwrap().options.map((align) => (
                <SelectItem key={align} value={align}>
                  {align}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>
      )}
      {node.parentId !== null && (
        <section className='space-y-3 p-4' aria-label='Actions'>
          <h3 className='text-xs font-semibold'>On click</h3>
          <Select
            value={actionType}
            onValueChange={(value) => {
              if (value === 'none' || value === 'url' || value === 'page') {
                setActionType(value);
                setError('');
                onChange({ ...node, action: undefined });
              }
            }}
          >
            <SelectTrigger aria-label='Click action'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className='z-100'>
              <SelectItem value='none'>No action</SelectItem>
              <SelectItem value='url'>Open link</SelectItem>
              <SelectItem value='page'>Go to page</SelectItem>
            </SelectContent>
          </Select>
          {actionType === 'url' && (
            <Input
              key={`${node.id}-url`}
              aria-label='Link URL'
              placeholder='https://example.com'
              defaultValue={
                node.action && node.action.type !== 'navigate'
                  ? actionLink(node.action, document)
                  : ''
              }
              onBlur={(event) => {
                const action = linkAction(event.target.value, document.nodes);

                if (action) {
                  setError('');
                  onChange({ ...node, action });
                } else {
                  setError(
                    event.target.value.trim().startsWith('#')
                      ? 'No layer has that name.'
                      : 'Use a valid website, email, telephone or section link.',
                  );
                }
              }}
            />
          )}
          {actionType === 'url' && (
            <p className='text-muted-foreground text-xs'>
              Use #name to scroll to the layer with that name.
            </p>
          )}
          {actionType === 'page' && (
            <Select
              value={node.action?.type === 'navigate' ? node.action.pageId : ''}
              onValueChange={(pageId) =>
                onChange({ ...node, action: { type: 'navigate', pageId } })
              }
            >
              <SelectTrigger aria-label='Destination page'>
                <SelectValue placeholder='Choose a page' />
              </SelectTrigger>
              <SelectContent className='z-100'>
                {pages.data?.map((page) => (
                  <SelectItem key={page.id} value={page.id}>
                    {page.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {error && (
            <p role='alert' className='text-xs text-destructive'>
              {error}
            </p>
          )}
        </section>
      )}
    </>
  );
}
