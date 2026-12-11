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
import { ColorInput } from '@texivora/ui/components/color-input';
import { Input } from '@texivora/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import { Ban } from 'lucide-react';
import { useState } from 'react';
import { pagesQueryOptions } from '../../-utils/pages';
import { InspectorRow } from './inspector-row';
import { InspectorSection } from './inspector-section';
import { TextAlignment } from './text-alignment';

const numberInput = 'h-8 bg-muted/60 text-xs';
const selectTrigger = 'w-full cursor-pointer text-xs';

/** The inspector a color input sits in, so its picker opens beside it. */
function inspectorPanel(trigger: HTMLElement) {
  return trigger.closest<HTMLElement>('aside, [role="dialog"]');
}

export function AppearanceInspector({
  node,
  document,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  onChange: (node: PageNode) => void;
}) {
  const { projectId, partId } = useParams({ strict: false });
  const pages = useQuery({
    ...pagesQueryOptions(projectId ?? '', partId ?? ''),
    enabled: !!projectId && !!partId,
  });
  const [actionType, setActionType] = useState(
    node.action?.type === 'navigate' ? 'page' : node.action ? 'url' : 'none',
  );
  const [error, setError] = useState('');

  const combined = node.type === 'rectangle' && node.operation !== undefined;

  function appearance(value: NonNullable<PageNode['appearance']>) {
    onChange({ ...node, appearance: { ...node.appearance, ...value } });
  }

  /** Takes the border off entirely: its width and its color. */
  function removeBorder() {
    const {
      borderColor: _color,
      borderWidth: _width,
      ...rest
    } = node.appearance ?? {};
    onChange({ ...node, appearance: rest });
  }

  return (
    <>
      <InspectorSection title='Appearance'>
        <InspectorRow label='Fill'>
          <ColorInput
            label='Fill color'
            beside={inspectorPanel}
            value={
              node.appearance?.fill ??
              (node.parentId === null || node.type === 'text'
                ? '#ffffff'
                : '#e2e8f0')
            }
            onChange={(fill) => appearance({ fill })}
          />
          <Button
            variant='ghost'
            size='icon-sm'
            type='button'
            aria-label='Remove fill'
            title='Remove fill'
            className='shrink-0 cursor-pointer'
            onClick={() => appearance({ fill: 'transparent' })}
          >
            <Ban />
          </Button>
        </InspectorRow>
        {!combined && (
          <InspectorRow label='Text color'>
            <ColorInput
              label='Text color'
              beside={inspectorPanel}
              value={node.appearance?.color ?? '#0f172a'}
              onChange={(color) => appearance({ color })}
            />
          </InspectorRow>
        )}
        {!combined && (
          <InspectorRow label='Corner radius'>
            <Input
              type='number'
              min={0}
              max={10000}
              value={node.appearance?.radius ?? 0}
              aria-label='Corner radius'
              className={numberInput}
              onChange={(event) => {
                const radius = event.target.valueAsNumber;

                if (Number.isFinite(radius) && radius >= 0 && radius <= 10000) {
                  appearance({ radius });
                }
              }}
            />
          </InspectorRow>
        )}
        <InspectorRow label='Opacity'>
          <Input
            type='number'
            min={0}
            max={100}
            value={Math.round((node.appearance?.opacity ?? 1) * 100)}
            aria-label='Opacity'
            className={numberInput}
            onChange={(event) => {
              const value = event.target.valueAsNumber;

              if (Number.isFinite(value) && value >= 0 && value <= 100) {
                appearance({ opacity: value / 100 });
              }
            }}
          />
        </InspectorRow>
        <InspectorRow label='Border width'>
          <Input
            type='number'
            min={0}
            max={100}
            value={node.appearance?.borderWidth ?? 0}
            aria-label='Border width'
            className={numberInput}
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
        </InspectorRow>
        <InspectorRow label='Border color'>
          <ColorInput
            label='Border color'
            beside={inspectorPanel}
            value={node.appearance?.borderColor ?? '#0f172a'}
            onChange={(borderColor) => appearance({ borderColor })}
          />
          <Button
            variant='ghost'
            size='icon-sm'
            type='button'
            aria-label='Remove border'
            title='Remove border'
            className='shrink-0 cursor-pointer'
            onClick={removeBorder}
          >
            <Ban />
          </Button>
        </InspectorRow>
      </InspectorSection>
      {node.type !== 'circle' && !combined && (
        <InspectorSection title='Typography'>
          <InspectorRow label='Font'>
            <Select
              value={node.appearance?.fontFamily ?? 'sans-serif'}
              onValueChange={(value) => {
                const parsed = pageAppearance.shape.fontFamily.safeParse(value);

                if (parsed.success) {
                  appearance({ fontFamily: parsed.data });
                }
              }}
            >
              <SelectTrigger
                aria-label='Font family'
                size='sm'
                className={selectTrigger}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className='z-100'>
                {pageAppearance.shape.fontFamily
                  .unwrap()
                  .options.map((font) => (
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
          </InspectorRow>
          <InspectorRow label='Size'>
            <Input
              type='number'
              aria-label='Font size'
              min={1}
              max={1000}
              className={numberInput}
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
          </InspectorRow>
          <InspectorRow label='Weight'>
            <Select
              value={node.appearance?.fontWeight ?? '400'}
              onValueChange={(value) => {
                const parsed = pageAppearance.shape.fontWeight.safeParse(value);

                if (parsed.success) {
                  appearance({ fontWeight: parsed.data });
                }
              }}
            >
              <SelectTrigger
                aria-label='Font weight'
                size='sm'
                className={selectTrigger}
              >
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
          </InspectorRow>
          <InspectorRow label='Line height'>
            <Input
              type='number'
              aria-label='Line height'
              step={0.1}
              min={0.5}
              max={5}
              className={numberInput}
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
          </InspectorRow>
          <InspectorRow label='Align'>
            <TextAlignment
              textAlign={node.appearance?.textAlign}
              verticalAlign={
                node.type === 'text'
                  ? (node.appearance?.verticalAlign ?? 'top')
                  : undefined
              }
              onChange={(value) => appearance(value)}
            />
          </InspectorRow>
        </InspectorSection>
      )}
      {node.parentId !== null && (
        <InspectorSection title='On click' label='Actions'>
          <InspectorRow label='Action'>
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
              <SelectTrigger
                aria-label='Click action'
                size='sm'
                className={selectTrigger}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className='z-100'>
                <SelectItem value='none'>No action</SelectItem>
                <SelectItem value='url'>Open link</SelectItem>
                <SelectItem value='page'>Go to page</SelectItem>
              </SelectContent>
            </Select>
          </InspectorRow>
          {actionType === 'url' && (
            <div className='space-y-1 pt-1'>
              <Input
                key={`${node.id}-url`}
                aria-label='Link URL'
                placeholder='https://example.com'
                className='h-8 text-xs'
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
              <p className='text-xs text-muted-foreground'>
                Use #name to scroll to the layer with that name.
              </p>
            </div>
          )}
          {actionType === 'page' && (
            <InspectorRow label='Page'>
              <Select
                value={
                  node.action?.type === 'navigate' ? node.action.pageId : ''
                }
                onValueChange={(pageId) =>
                  onChange({ ...node, action: { type: 'navigate', pageId } })
                }
              >
                <SelectTrigger
                  aria-label='Destination page'
                  size='sm'
                  className={selectTrigger}
                >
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
            </InspectorRow>
          )}
          {error && (
            <p role='alert' className='text-xs text-destructive'>
              {error}
            </p>
          )}
        </InspectorSection>
      )}
    </>
  );
}
