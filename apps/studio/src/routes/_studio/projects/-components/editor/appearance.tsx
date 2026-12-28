import {
  colorValue,
  type PageDocument,
  type PageHover,
  type PageNode,
  pageAppearance,
  radiusValue,
  typography,
} from '@texivora/kernel';
import { hasHover, hoveredNode } from '@texivora/page-renderer';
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
import { inputNumber } from '../../-utils/number-input';
import {
  changeTypography,
  detachTokens,
  type SavedElement,
  tokenStatus,
} from '../../-utils/tokens';
import { useCanvasTheme } from './canvas/theme';
import { useComponentDesign } from './components/design';
import { useHoverDesign } from './hover-design';
import {
  InspectorRow,
  InspectorRowControl,
  InspectorRowLabel,
} from './inspector-row';
import { InspectorSection, InspectorSectionTitle } from './inspector-section';
import { InspectorSelectTrigger } from './inspector-select-trigger';
import { ActionInput } from './links/action-input';
import { NumberInput } from './number-input';
import { OverrideMarker } from './override-marker';
import { TokenField } from './token-field';
import { TokenMenuItem, TokenMenuValue, TokenSwatch } from './token-menu';

/** The inspector a color input sits in, so its picker opens beside it. */
function inspectorPanel(trigger: HTMLElement) {
  return trigger.closest<HTMLElement>('aside, [role="dialog"]');
}

/** The text color an element shows, its own or the closest one around it. */
function textColor(
  document: PageDocument,
  node: PageNode,
  hovering: boolean,
): NonNullable<PageNode['appearance']>['color'] {
  // Everything around an element is under the pointer with it.
  const { appearance } = hovering ? hoveredNode(node) : node;
  const parent = document.nodes.find((item) => item.id === node.parentId);

  if (appearance?.color && appearance.color !== 'inherit') {
    return appearance.color;
  }

  return parent && textColor(document, parent, hovering);
}

/** What a text color field shows for its value. */
function colorName(color: string, inherits: boolean) {
  if (inherits) {
    return 'Inherited';
  }

  return color === 'transparent' ? 'None' : color;
}

export function AppearanceInspector({
  node,
  document,
  savedElement,
  onChange,
}: {
  node: PageNode;
  document: PageDocument;
  savedElement: SavedElement;
  onChange: (node: PageNode) => void;
}) {
  const { theme, saved, scheme } = useCanvasTheme();
  const design = useComponentDesign();
  const { hovered, setHovered } = useHoverDesign();
  const hovering = hovered === node.id;
  // Fields the hover design leaves alone show the element's own values.
  const look = hovering ? hoveredNode(node).appearance : node.appearance;
  const combined = node.type === 'rectangle' && node.operation !== undefined;
  // A bound color shows the value of the scheme the canvases show.
  const fill =
    colorValue(look?.fill, theme, scheme) ??
    (node.parentId === null ||
    node.type === 'text' ||
    node.type === 'image' ||
    node.type === 'icon'
      ? '#ffffff'
      : '#e2e8f0');
  const parent = document.nodes.find((item) => item.id === node.parentId);
  const inherits =
    parent !== undefined &&
    (look?.color === undefined || look.color === 'inherit');
  const color =
    colorValue(textColor(document, node, hovering), theme, scheme) ?? '#0f172a';
  const colorLabel = node.type === 'icon' ? 'Icon color' : 'Text color';
  const borderColor = colorValue(look?.borderColor, theme, scheme) ?? '#0f172a';
  const radius = radiusValue(node.appearance?.radius, theme) ?? 0;
  const type = typography(node.appearance, theme);
  // Only once the theme has loaded, so nothing reads as missing before.
  // Publishing checks every size class and state, not only the ones on show.
  const tokens =
    saved && theme
      ? tokenStatus(savedElement.document, savedElement.node, saved, theme)
      : undefined;
  const colorTokens = theme?.colors ?? [];

  function appearance(value: NonNullable<PageNode['appearance']>) {
    onChange({ ...node, appearance: { ...node.appearance, ...value } });
  }

  /** Changes the look being edited: the element's own or its hover design. */
  function paint(value: PageHover) {
    if (!hovering) {
      appearance(value);

      return;
    }

    // A color alone would show nothing on an element without a border.
    const border = value.borderColor &&
      !look?.borderWidth && { borderWidth: 1 };

    appearance({ hover: { ...node.appearance?.hover, ...border, ...value } });
  }

  function typeChange(change: Parameters<typeof changeTypography>[2]) {
    onChange({
      ...node,
      appearance: changeTypography(node.appearance, theme, change),
    });
  }

  function removeHover() {
    const { hover: _hover, ...rest } = node.appearance ?? {};
    onChange({ ...node, appearance: rest });
  }

  function colorSwatch(token: (typeof colorTokens)[number]) {
    return <TokenSwatch style={{ background: token[scheme] }} />;
  }

  /** Takes the border off entirely: its width and its color. */
  function removeBorder() {
    if (hovering) {
      paint({ borderWidth: 0 });

      return;
    }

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
              onClick={() =>
                savedElement.onChange(
                  detachTokens(savedElement.node, tokens.gone),
                )
              }
            >
              Detach missing tokens
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {tokens && tokens.unsaved.length > 0 && (
        <Alert variant='warning' className='text-xs'>
          <AlertDescription>
            This element uses a token from the unsaved theme. Save the theme
            before publishing.
          </AlertDescription>
        </Alert>
      )}
      {tokens && tokens.deleted.length > 0 && (
        <Alert variant='warning' className='text-xs'>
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
          {/* A page is always under the pointer. */}
          {(node.parentId !== null || design) && (
            <SegmentedControl
              aria-label='Look to edit'
              className='ml-auto'
              value={hovering ? 'hover' : 'normal'}
              onValueChange={(value) =>
                setHovered(value === 'hover' ? node.id : null)
              }
            >
              <SegmentedControlItem
                value='normal'
                className='w-auto px-2 text-xs'
              >
                Normal
              </SegmentedControlItem>
              <SegmentedControlItem
                value='hover'
                className='w-auto px-2 text-xs'
              >
                Hover
              </SegmentedControlItem>
            </SegmentedControl>
          )}
        </div>
        <InspectorRow>
          <InspectorRowLabel>Fill</InspectorRowLabel>
          <InspectorRowControl>
            <TokenField
              label='Fill'
              value={look?.fill}
              tokens={colorTokens}
              preview={colorSwatch}
              onBind={(fill) => paint({ fill })}
              onDetach={() => paint({ fill })}
              actions={
                <TokenMenuItem onSelect={() => paint({ fill: 'transparent' })}>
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
                    onChange={(fill) => paint({ fill })}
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
                value={look?.color}
                tokens={colorTokens}
                preview={colorSwatch}
                onBind={(color) => paint({ color })}
                onDetach={() => paint({ color })}
                actions={
                  parent &&
                  !inherits && (
                    <TokenMenuItem onSelect={() => paint({ color: 'inherit' })}>
                      Inherit from parent
                    </TokenMenuItem>
                  )
                }
              >
                <ColorInput beside={inspectorPanel}>
                  <ColorInputTrigger aria-label={colorLabel}>
                    <ColorInputSwatch style={{ background: color }} />
                    <ColorInputValue>
                      {colorName(color, inherits)}
                    </ColorInputValue>
                  </ColorInputTrigger>
                  <ColorInputContent>
                    <ColorInputTitle>{colorLabel}</ColorInputTitle>
                    <ColorPicker01
                      value={color === 'transparent' ? '#ffffff' : color}
                      onChange={(color) => paint({ color })}
                    />
                  </ColorInputContent>
                </ColorInput>
              </TokenField>
            </InspectorRowControl>
          </InspectorRow>
        )}
        {!combined && !hovering && (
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
              value={Math.round((look?.opacity ?? 1) * 100)}
              aria-label='Opacity'
              onChange={(event) => {
                const value = inputNumber(event.currentTarget);

                if (value !== undefined) {
                  paint({ opacity: value / 100 });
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
              value={look?.borderWidth ?? 0}
              aria-label='Border width'
              onChange={(event) => {
                const borderWidth = inputNumber(event.currentTarget);

                if (borderWidth !== undefined) {
                  paint({ borderWidth });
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
              value={look?.borderColor}
              tokens={colorTokens}
              preview={colorSwatch}
              onBind={(borderColor) => paint({ borderColor })}
              onDetach={() => paint({ borderColor })}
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
                    onChange={(borderColor) => paint({ borderColor })}
                  />
                </ColorInputContent>
              </ColorInput>
            </TokenField>
          </InspectorRowControl>
        </InspectorRow>
        {hovering && hasHover(node) && (
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='w-full cursor-pointer'
            onClick={removeHover}
          >
            Remove hover design
          </Button>
        )}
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
          <ActionInput
            action={node.action}
            document={document}
            onChange={(action) => onChange({ ...node, action })}
          />
        </InspectorSection>
      )}
    </>
  );
}
