import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import {
  actionLink,
  colorValue,
  linkAction,
  type PageDocument,
  type PageNode,
  pageAppearance,
  pageRoleOf,
  radiusValue,
  typography,
} from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  ColorInput,
  ColorInputContent,
  ColorInputSwatch,
  ColorInputTitle,
  ColorInputTrigger,
  ColorInputValue,
} from '@texivora/ui/components/color-input';
import { ColorPicker01 } from '@texivora/ui/components/color-picker/color-picker-01';
import { Input } from '@texivora/ui/components/input';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
} from 'lucide-react';
import { useState } from 'react';
import { inputNumber } from '../../-utils/number-input';
import { pagesQueryOptions } from '../../-utils/pages';
import {
  changeTypography,
  detachTokens,
  tokenStatus,
} from '../../-utils/tokens';
import { useCanvasTheme } from './canvas/theme';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { InspectorSelectTrigger } from './inspector-select-trigger';
import { NumberInput } from './number-input';
import { OverrideMarker } from './override-marker';
import { TokenField } from './token-field';
import { TokenMenuItem, TokenMenuValue, TokenSwatch } from './token-menu';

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
  // Nobody goes to a Not found or Error page on purpose.
  const linkable = pages.data?.filter((page) => !pageRoleOf(page.slug));
  const [actionType, setActionType] = useState(
    node.action?.type === 'navigate' ? 'page' : node.action ? 'url' : 'none',
  );
  const [error, setError] = useState('');

  const { theme, saved, scheme } = useCanvasTheme();
  const combined = node.type === 'rectangle' && node.operation !== undefined;
  // A bound color shows the value of the scheme the canvases show.
  const fill =
    colorValue(node.appearance?.fill, theme, scheme) ??
    (node.parentId === null ||
    node.type === 'text' ||
    node.type === 'image' ||
    node.type === 'icon'
      ? '#ffffff'
      : '#e2e8f0');
  const color = colorValue(node.appearance?.color, theme, scheme) ?? '#0f172a';
  const colorLabel = node.type === 'icon' ? 'Icon color' : 'Text color';
  const borderColor =
    colorValue(node.appearance?.borderColor, theme, scheme) ?? '#0f172a';
  const radius = radiusValue(node.appearance?.radius, theme) ?? 0;
  const type = typography(node.appearance, theme);
  // Only once the theme has loaded, so nothing reads as missing before.
  const tokens =
    saved && theme ? tokenStatus(document, node, saved, theme) : undefined;
  const colorTokens = theme?.colors ?? [];

  function appearance(value: NonNullable<PageNode['appearance']>) {
    onChange({ ...node, appearance: { ...node.appearance, ...value } });
  }

  function typeChange(change: Parameters<typeof changeTypography>[2]) {
    onChange({
      ...node,
      appearance: changeTypography(node.appearance, theme, change),
    });
  }

  function colorSwatch(token: (typeof colorTokens)[number]) {
    return <TokenSwatch style={{ background: token[scheme] }} />;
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
      {tokens && tokens.gone.length > 0 && (
        <Alert variant='destructive' className='text-xs'>
          <AlertDescription className='space-y-2'>
            <p>
              This element uses a theme token that no longer exists, so the site
              cannot be published.
            </p>
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='cursor-pointer'
              onClick={() => onChange(detachTokens(node, tokens.gone))}
            >
              Detach missing tokens
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {tokens && tokens.unsaved.length > 0 && (
        <Alert className='text-xs'>
          <AlertDescription>
            This element uses a token from the unsaved theme. Save the theme
            before publishing.
          </AlertDescription>
        </Alert>
      )}
      {tokens && tokens.deleted.length > 0 && (
        <Alert className='text-xs'>
          <AlertDescription>
            This element uses a token deleted in the unsaved theme. The theme
            cannot be saved while a saved page uses it.
          </AlertDescription>
        </Alert>
      )}
      <InspectorSection>
        <div className='flex items-center'>
          <InspectorSectionTitle>Appearance</InspectorSectionTitle>
          <OverrideMarker group='appearance' />
        </div>
        <InspectorRow>
          <InspectorRowLabel>Fill</InspectorRowLabel>
          <InspectorRowControl>
            <TokenField
              label='Fill'
              value={node.appearance?.fill}
              tokens={colorTokens}
              preview={colorSwatch}
              onBind={(fill) => appearance({ fill })}
              onDetach={() => appearance({ fill })}
              actions={
                <TokenMenuItem
                  onSelect={() => appearance({ fill: 'transparent' })}
                >
                  Remove fill
                </TokenMenuItem>
              }
            >
              <ColorInput beside={inspectorPanel}>
                <ColorInputTrigger aria-label='Fill color'>
                  <ColorInputSwatch style={{ background: fill }} />
                  <ColorInputValue>
                    {fill === 'transparent' ? 'None' : fill}
                  </ColorInputValue>
                </ColorInputTrigger>
                <ColorInputContent>
                  <ColorInputTitle>Fill color</ColorInputTitle>
                  <ColorPicker01
                    value={fill === 'transparent' ? '#ffffff' : fill}
                    onChange={(fill) => appearance({ fill })}
                  />
                </ColorInputContent>
              </ColorInput>
            </TokenField>
          </InspectorRowControl>
        </InspectorRow>
        {!combined && (
          <InspectorRow>
            <InspectorRowLabel>{colorLabel}</InspectorRowLabel>
            <InspectorRowControl>
              <TokenField
                label={colorLabel}
                value={node.appearance?.color}
                tokens={colorTokens}
                preview={colorSwatch}
                onBind={(color) => appearance({ color })}
                onDetach={() => appearance({ color })}
              >
                <ColorInput beside={inspectorPanel}>
                  <ColorInputTrigger aria-label={colorLabel}>
                    <ColorInputSwatch style={{ background: color }} />
                    <ColorInputValue>
                      {color === 'transparent' ? 'None' : color}
                    </ColorInputValue>
                  </ColorInputTrigger>
                  <ColorInputContent>
                    <ColorInputTitle>{colorLabel}</ColorInputTitle>
                    <ColorPicker01
                      value={color === 'transparent' ? '#ffffff' : color}
                      onChange={(color) => appearance({ color })}
                    />
                  </ColorInputContent>
                </ColorInput>
              </TokenField>
            </InspectorRowControl>
          </InspectorRow>
        )}
        {!combined && (
          <InspectorRow>
            <InspectorRowLabel>Corner radius</InspectorRowLabel>
            <InspectorRowControl>
              <TokenField
                label='Corner radius'
                value={node.appearance?.radius}
                tokens={theme?.radii ?? []}
                preview={(token) => (
                  <TokenMenuValue className='order-last'>
                    {token.value}
                  </TokenMenuValue>
                )}
                onBind={(radius) => appearance({ radius })}
                onDetach={() => appearance({ radius })}
              >
                <NumberInput
                  max={10000}
                  value={radius}
                  aria-label='Corner radius'
                  onChange={(event) => {
                    const radius = inputNumber(event.currentTarget);

                    if (radius !== undefined) {
                      appearance({ radius });
                    }
                  }}
                />
              </TokenField>
            </InspectorRowControl>
          </InspectorRow>
        )}
        <InspectorRow>
          <InspectorRowLabel>Opacity</InspectorRowLabel>
          <InspectorRowControl>
            <NumberInput
              max={100}
              value={Math.round((node.appearance?.opacity ?? 1) * 100)}
              aria-label='Opacity'
              onChange={(event) => {
                const value = inputNumber(event.currentTarget);

                if (value !== undefined) {
                  appearance({ opacity: value / 100 });
                }
              }}
            />
          </InspectorRowControl>
        </InspectorRow>
        <InspectorRow>
          <InspectorRowLabel>Border width</InspectorRowLabel>
          <InspectorRowControl>
            <NumberInput
              max={100}
              value={node.appearance?.borderWidth ?? 0}
              aria-label='Border width'
              onChange={(event) => {
                const borderWidth = inputNumber(event.currentTarget);

                if (borderWidth !== undefined) {
                  appearance({ borderWidth });
                }
              }}
            />
          </InspectorRowControl>
        </InspectorRow>
        <InspectorRow>
          <InspectorRowLabel>Border color</InspectorRowLabel>
          <InspectorRowControl>
            <TokenField
              label='Border color'
              value={node.appearance?.borderColor}
              tokens={colorTokens}
              preview={colorSwatch}
              onBind={(borderColor) => appearance({ borderColor })}
              onDetach={() => appearance({ borderColor })}
              actions={
                <TokenMenuItem onSelect={removeBorder}>
                  Remove border
                </TokenMenuItem>
              }
            >
              <ColorInput beside={inspectorPanel}>
                <ColorInputTrigger aria-label='Border color'>
                  <ColorInputSwatch style={{ background: borderColor }} />
                  <ColorInputValue>
                    {borderColor === 'transparent' ? 'None' : borderColor}
                  </ColorInputValue>
                </ColorInputTrigger>
                <ColorInputContent>
                  <ColorInputTitle>Border color</ColorInputTitle>
                  <ColorPicker01
                    value={
                      borderColor === 'transparent' ? '#ffffff' : borderColor
                    }
                    onChange={(borderColor) => appearance({ borderColor })}
                  />
                </ColorInputContent>
              </ColorInput>
            </TokenField>
          </InspectorRowControl>
        </InspectorRow>
      </InspectorSection>
      {(node.type === 'text' ||
        node.type === 'component' ||
        (node.type === 'rectangle' && !combined)) && (
        <InspectorSection>
          <InspectorSectionTitle>Typography</InspectorSectionTitle>
          <InspectorRow>
            <InspectorRowLabel>Style</InspectorRowLabel>
            <InspectorRowControl>
              <Select
                value={node.appearance?.textStyle?.token ?? 'none'}
                onValueChange={(value) => {
                  if (value === 'none') {
                    typeChange({});
                  } else {
                    appearance({ textStyle: { token: value } });
                  }
                }}
              >
                <InspectorSelectTrigger aria-label='Text style'>
                  <SelectValue placeholder='Missing style' />
                </InspectorSelectTrigger>
                <SelectContent className='z-100'>
                  <SelectItem value='none'>None</SelectItem>
                  {theme?.textStyles.map((style) => (
                    <SelectItem key={style.id} value={style.id}>
                      {style.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Font</InspectorRowLabel>
            <InspectorRowControl>
              <Select
                value={type.fontFamily ?? 'sans-serif'}
                onValueChange={(value) => {
                  const parsed =
                    pageAppearance.shape.fontFamily.safeParse(value);

                  if (parsed.success) {
                    typeChange({ fontFamily: parsed.data });
                  }
                }}
              >
                <InspectorSelectTrigger aria-label='Font family'>
                  <SelectValue />
                </InspectorSelectTrigger>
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
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Size</InspectorRowLabel>
            <InspectorRowControl>
              <NumberInput
                aria-label='Font size'
                min={1}
                max={1000}
                value={
                  type.fontSize ??
                  (node.type === 'text' && node.variant === 'heading' ? 32 : 16)
                }
                onChange={(event) => {
                  const fontSize = inputNumber(event.currentTarget);

                  if (fontSize !== undefined) {
                    typeChange({ fontSize });
                  }
                }}
              />
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Weight</InspectorRowLabel>
            <InspectorRowControl>
              <Select
                value={type.fontWeight ?? '400'}
                onValueChange={(value) => {
                  const parsed =
                    pageAppearance.shape.fontWeight.safeParse(value);

                  if (parsed.success) {
                    typeChange({ fontWeight: parsed.data });
                  }
                }}
              >
                <InspectorSelectTrigger aria-label='Font weight'>
                  <SelectValue />
                </InspectorSelectTrigger>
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
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Line height</InspectorRowLabel>
            <InspectorRowControl>
              <NumberInput
                aria-label='Line height'
                step={0.1}
                min={0.5}
                max={5}
                value={type.lineHeight ?? 1.5}
                onChange={(event) => {
                  const lineHeight = inputNumber(event.currentTarget);

                  if (lineHeight !== undefined) {
                    typeChange({ lineHeight });
                  }
                }}
              />
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Letter spacing</InspectorRowLabel>
            <InspectorRowControl>
              <NumberInput
                aria-label='Letter spacing'
                min={-100}
                max={100}
                value={type.letterSpacing ?? 0}
                onChange={(event) => {
                  const letterSpacing = inputNumber(event.currentTarget);

                  if (letterSpacing !== undefined) {
                    typeChange({ letterSpacing });
                  }
                }}
              />
            </InspectorRowControl>
          </InspectorRow>
          <InspectorRow>
            <InspectorRowLabel>Align</InspectorRowLabel>
            <InspectorRowControl>
              <div className='flex flex-wrap gap-1'>
                <SegmentedControl
                  aria-label='Text alignment'
                  value={node.appearance?.textAlign ?? 'left'}
                  onValueChange={(value) => {
                    appearance({
                      textAlign: pageAppearance.shape.textAlign.parse(value),
                    });
                  }}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <SegmentedControlItem
                        value='left'
                        aria-label='Align text left'
                      >
                        <AlignLeft />
                      </SegmentedControlItem>
                    </TooltipTrigger>
                    <TooltipContent>Align text left</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <SegmentedControlItem
                        value='center'
                        aria-label='Center text'
                      >
                        <AlignCenter />
                      </SegmentedControlItem>
                    </TooltipTrigger>
                    <TooltipContent>Center text</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <SegmentedControlItem
                        value='right'
                        aria-label='Align text right'
                      >
                        <AlignRight />
                      </SegmentedControlItem>
                    </TooltipTrigger>
                    <TooltipContent>Align text right</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <SegmentedControlItem
                        value='justify'
                        aria-label='Justify text'
                      >
                        <AlignJustify />
                      </SegmentedControlItem>
                    </TooltipTrigger>
                    <TooltipContent>Justify text</TooltipContent>
                  </Tooltip>
                </SegmentedControl>
                {node.type === 'text' && (
                  <SegmentedControl
                    aria-label='Vertical text alignment'
                    value={node.appearance?.verticalAlign ?? 'top'}
                    onValueChange={(value) => {
                      appearance({
                        verticalAlign:
                          pageAppearance.shape.verticalAlign.parse(value),
                      });
                    }}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SegmentedControlItem
                          value='top'
                          aria-label='Text at top'
                        >
                          <AlignVerticalJustifyStart />
                        </SegmentedControlItem>
                      </TooltipTrigger>
                      <TooltipContent>Text at top</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SegmentedControlItem
                          value='middle'
                          aria-label='Text in middle'
                        >
                          <AlignVerticalJustifyCenter />
                        </SegmentedControlItem>
                      </TooltipTrigger>
                      <TooltipContent>Text in middle</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SegmentedControlItem
                          value='bottom'
                          aria-label='Text at bottom'
                        >
                          <AlignVerticalJustifyEnd />
                        </SegmentedControlItem>
                      </TooltipTrigger>
                      <TooltipContent>Text at bottom</TooltipContent>
                    </Tooltip>
                  </SegmentedControl>
                )}
              </div>
            </InspectorRowControl>
          </InspectorRow>
        </InspectorSection>
      )}
      {node.parentId !== null && (
        <InspectorSection aria-label='Actions'>
          <InspectorSectionTitle>On click</InspectorSectionTitle>
          <InspectorRow>
            <InspectorRowLabel>Action</InspectorRowLabel>
            <InspectorRowControl>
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
                <InspectorSelectTrigger aria-label='Click action'>
                  <SelectValue />
                </InspectorSelectTrigger>
                <SelectContent className='z-100'>
                  <SelectItem value='none'>No action</SelectItem>
                  <SelectItem value='url'>Open link</SelectItem>
                  <SelectItem value='page'>Go to page</SelectItem>
                </SelectContent>
              </Select>
            </InspectorRowControl>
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
            <InspectorRow>
              <InspectorRowLabel>Page</InspectorRowLabel>
              <InspectorRowControl>
                <Select
                  value={
                    node.action?.type === 'navigate' ? node.action.pageId : ''
                  }
                  onValueChange={(pageId) =>
                    onChange({ ...node, action: { type: 'navigate', pageId } })
                  }
                >
                  <InspectorSelectTrigger aria-label='Destination page'>
                    <SelectValue placeholder='Choose a page' />
                  </InspectorSelectTrigger>
                  <SelectContent className='z-100'>
                    {linkable?.map((page) => (
                      <SelectItem key={page.id} value={page.id}>
                        {page.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </InspectorRowControl>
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
