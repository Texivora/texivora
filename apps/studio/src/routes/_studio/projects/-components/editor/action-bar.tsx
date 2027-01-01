import { Link, useSearch } from '@tanstack/react-router';
import {
  isPropLink,
  isValueLink,
  isValueSource,
  nodeTemplate,
  type PageNode,
  type PropLink,
  repeatedVariable,
  textProps,
  type ValueLink,
  type ValueSource,
  valueSource,
} from '@texivora/kernel';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTitle,
} from '@texivora/ui/components/popover';
import { Tabs, TabsContent, TabsList } from '@texivora/ui/components/tabs';
import { cn } from '@texivora/ui/lib/utils';
import {
  Braces,
  DatabaseZap,
  Image,
  Layers2,
  Rows3,
  SlidersHorizontal,
  SquareFunction,
  TextQuote,
  Unlink,
} from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { z } from 'zod';
import { notify } from '../../../-utils/notify';
import { useQueryDock } from '../../-hooks/query-dock';
import type { useValueSources } from '../../-hooks/value-sources';
import { isWorded, textSources } from '../../-utils/element-places';
import {
  insertValue,
  templateParts,
  unlinkTemplate,
  type WordedNode,
} from '../../-utils/text-template';
import { BarButton, BarPopoverContent } from './bar-button';
import { ElementBarContext } from './bar-context';
import { BarTab } from './bar-tab';
import { useTextCaret } from './canvas/caret';
import { useLinkedValue, useValueWords } from './canvas/data';
import { useCanvasViewport } from './canvas/overlay';
import { ComponentActions } from './components/bar';
import { CopyFill } from './components/fill';
import { ValueDisplayInput } from './links/display';
import { PluginValues } from './links/plugin-values';
import { VariableList } from './links/variable-list';
import { ElementStatesMenu } from './states/menu';
import { usePageSource } from './states/source';

/** The element's box on the screen, read again as the canvas moves. */
type Measurable = { getBoundingClientRect: () => DOMRect };

/**
 * A tab of the action bar and the panel it opens. Panels are all as wide, so
 * switching tabs never moves them to the bar's other side.
 */
type BarPanel = {
  value: string;
  label: string;
  icon: ReactNode;
  className?: string;
  /** Whether the content has a title of its own. */
  titled?: boolean;
  content: ReactNode;
};

/**
 * A narrow bar to the right of the selected element on the canvas, for what it shows
 * from data: values in a text, an image and its description, what fills a
 * copy of a component, and its states. It follows the element as the canvas scrolls,
 * zooms and the element moves, and never takes focus from the canvas. Its tabs
 * share one panel beside it; its other buttons act at once.
 */
export function ElementActionBar({
  node,
  inner,
  anchor,
  instance,
  propsEditor,
  panel,
  onPanel,
  onChange,
}: {
  node: PageNode;
  /** The element chosen inside the copy the bar is for. */
  inner?: PageNode | undefined;
  anchor: Measurable;
  instance: string;
  /** The component's props, for the elements that show them. */
  propsEditor?: ReactNode;
  /** The open panel's tab. */
  panel?: string | undefined;
  onPanel?: ((panel: string | undefined) => void) | undefined;
  onChange: (node: PageNode) => void;
}) {
  const toolbar = useRef<HTMLDivElement>(null);
  const caret = useTextCaret();
  const collapsed = useSearch({
    strict: false,
    select: (search) => search.collapsedLists?.includes(node.id) === true,
  });
  const viewport = useCanvasViewport();
  const boundedAnchor = {
    getBoundingClientRect: () => {
      const box = anchor.getBoundingClientRect();
      const bounds = viewport?.getBoundingClientRect();

      if (!bounds) {
        return box;
      }

      const right = Math.max(
        bounds.left + 8,
        Math.min(box.right, bounds.right - 48),
      );
      const top = Math.max(
        bounds.top + 8,
        Math.min(box.top, bounds.bottom - 180),
      );

      return new DOMRect(right, top, 0, 0);
    },
  };
  const dock = useQueryDock();
  const words = useValueWords(node);
  const value = textValue(node);
  const { column } = useLinkedValue(value);
  const stated = usePageSource() !== null;
  const root = node.parentId === null;
  const written = inner ?? node;
  const worded =
    written.parentId !== null &&
    (written.type === 'text' ||
      (written.type === 'rectangle' && !written.isGroup && !written.operation));
  const image = !root && node.type === 'image';

  if (!worded && !image && !stated) {
    return null;
  }

  function close() {
    onPanel?.(undefined);
  }

  /** Whether the text has it now, which is not so when it is full. */
  function insert(link: ValueLink | PropLink | ValueSource) {
    const next = isWorded(written)
      ? insertValue(written, link, caret.current)
      : undefined;

    if (next) {
      onChange(next);
    } else {
      notify.error(
        'Value not added',
        `A text holds at most ${templateParts} words and values.`,
      );
    }

    return next;
  }

  /** Puts what a plugin gives in the text and opens where it is set up. */
  function insertSource({
    id,
    source,
    start,
  }: ReturnType<typeof useValueSources>[number]) {
    close();

    const started = start?.({ value: '' });
    const placed = started && insert(valueSource.parse({ source, ...started }));

    if (started && !placed) {
      return;
    }

    // Among others it is the one that was not there. Without a start, it is
    // a new one, which the text gets once it is set up.
    const before = textSources(written);
    const index = placed
      ? textSources(placed).findIndex((item, at) => item !== before[at])
      : before.length;

    dock.openValue({
      element: written.id,
      place: 'text',
      field: String(index),
      source: id,
    });
  }

  const tabs: BarPanel[] = [];

  if (worded && (!inner || inner.type === 'text')) {
    tabs.push({
      value: 'value',
      label: 'Insert value',
      icon: <Braces />,
      content: (
        <VariableList
          props
          // A component's design has no variables of the page a copy is on.
          variables={!inner}
          onClose={close}
          onPick={(link) => {
            close();

            if (!link) {
              return;
            }

            insert(link);
          }}
        >
          <PluginValues onChoose={insertSource} />
        </VariableList>
      ),
    });
  }

  // An article shows as it is, without a piece in it to click.
  if (value && node.type === 'text' && column?.type === 'formatted') {
    tabs.push({
      value: 'valueFormat',
      label: 'Format value',
      icon: <SlidersHorizontal />,
      className: 'gap-2 p-3',
      content: (
        <ValueDisplayInput
          value={value.display}
          type={column.type}
          onChange={(display) =>
            onChange({
              ...node,
              links: { ...node.links, text: [{ ...value, display }] },
            })
          }
        />
      ),
    });
  }

  if (image && node.type === 'image') {
    tabs.push(
      {
        value: 'image',
        label: 'Link image',
        icon: <Image />,
        content: (
          <VariableList
            types={['image']}
            value={
              isValueLink(node.links?.image) ? node.links.image : undefined
            }
            onClose={close}
            onPick={(image) => {
              close();
              onChange({ ...node, links: { ...node.links, image } });
            }}
          />
        ),
      },
      {
        value: 'description',
        label: 'Link description',
        icon: <TextQuote />,
        content: (
          <VariableList
            value={node.links?.alt}
            onClose={close}
            onPick={(alt) => {
              close();
              onChange({ ...node, links: { ...node.links, alt } });
            }}
          />
        ),
      },
    );
  }

  if (node.type === 'image' && node.links?.alt) {
    tabs.push({
      value: 'descriptionFormat',
      label: 'Format description',
      icon: <SlidersHorizontal />,
      className: 'gap-2 p-3',
      content: <DescriptionFormat node={node} onChange={onChange} />,
    });
  }

  if (propsEditor) {
    tabs.push({
      value: 'props',
      label: 'Props',
      icon: <SquareFunction />,
      content: propsEditor,
    });
  }

  if (node.type === 'component') {
    tabs.push({
      value: 'data',
      label: 'Connect data',
      icon: <DatabaseZap />,
      className: 'gap-2 p-3',
      titled: true,
      content: <CopyFill node={node} onClose={close} />,
    });
  }

  if (stated) {
    tabs.push({
      value: 'states',
      label: 'States',
      icon: <Layers2 />,
      className: 'gap-2 p-3',
      titled: true,
      content: <ElementStatesMenu node={node} />,
    });
  }

  const shown = tabs.find((tab) => tab.value === panel);

  return (
    <ElementBarContext value={{ toolbar, instance }}>
      <Tabs
        orientation='vertical'
        activationMode='manual'
        className='contents'
        value={shown?.value ?? ''}
        onValueChange={(value) => onPanel?.(value)}
      >
        <Popover open>
          <PopoverAnchor virtualRef={{ current: boundedAnchor }} />
          <PopoverContent
            ref={toolbar}
            role='toolbar'
            aria-label='Element actions'
            aria-labelledby={undefined}
            side='right'
            align='start'
            sideOffset={8}
            updatePositionStrategy='always'
            collisionBoundary={viewport}
            collisionPadding={8}
            sticky='always'
            className='w-auto flex-col items-center gap-0.5 overflow-visible rounded-md p-0.5 data-[state=open]:animate-none'
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onInteractOutside={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => event.preventDefault()}
          >
            <TabsList
              aria-label='Element panels'
              className='h-auto w-auto flex-col gap-0.5 bg-transparent p-0 text-foreground'
            >
              {tabs.map((tab) => (
                <BarTab
                  key={tab.value}
                  value={tab.value}
                  label={tab.label}
                  onClose={close}
                >
                  {tab.icon}
                </BarTab>
              ))}
            </TabsList>
            {worded &&
              !inner &&
              nodeTemplate(node)?.some(
                (part) => isValueLink(part) || isValueSource(part),
              ) &&
              'links' in node &&
              textProps(node).length === 0 && (
                <BarButton
                  label='Unlink values'
                  onClick={() =>
                    onChange(
                      unlinkTemplate(node as WordedNode, (link) =>
                        isPropLink(link) ? undefined : words(link),
                      ),
                    )
                  }
                >
                  <Unlink />
                </BarButton>
              )}
            {node.type === 'image' &&
              (node.links?.image || node.links?.alt) && (
                <BarButton
                  label='Unlink image'
                  onClick={() => {
                    const { image, alt, ...links } = node.links ?? {};
                    const asset = assetId.safeParse(
                      isValueLink(image) && words(image),
                    );
                    const description = alt && words(alt);
                    // An image with no library image of its own, and no row to
                    // take one from, stays linked so it still has one to show.
                    const kept =
                      image && !asset.success && !node.assetId ? { image } : {};

                    onChange({
                      ...node,
                      ...(asset.success && { assetId: asset.data }),
                      ...(description !== undefined && { alt: description }),
                      links: { ...links, ...kept },
                    });
                  }}
                >
                  <Unlink />
                </BarButton>
              )}
            {repeatedVariable(node) && (
              <BarButton
                label={
                  collapsed ? 'Show repeated items' : 'Hide repeated items'
                }
                asChild
              >
                <Link
                  to='.'
                  resetScroll={false}
                  search={(previous) => ({
                    ...previous,
                    collapsedLists: collapsed
                      ? previous.collapsedLists?.filter((id) => id !== node.id)
                      : [...(previous.collapsedLists ?? []), node.id],
                  })}
                >
                  <Rows3 />
                </Link>
              </BarButton>
            )}
            <ComponentActions node={node} />
          </PopoverContent>
        </Popover>
        {shown && (
          <Popover
            open
            onOpenChange={(next) => {
              if (!next) {
                close();
              }
            }}
          >
            <BarPopoverContent
              key={shown.value}
              className='w-auto gap-0 p-0 text-xs'
              onOpenAutoFocus={(event) => {
                // Props are dragged first, so none of its buttons is focused.
                if (shown.value === 'props') {
                  event.preventDefault();
                }
              }}
              onCloseAutoFocus={(event) => event.preventDefault()}
              // Focus also moves by itself, such as back to a prop whose
              // settings just closed, so only a press outside closes this.
              onFocusOutside={(event) => event.preventDefault()}
              onInteractOutside={(event) => {
                // The bar's tabs switch or close the panel themselves.
                if (
                  event.target instanceof Node &&
                  toolbar.current?.contains(event.target)
                ) {
                  event.preventDefault();
                }
              }}
            >
              <TabsContent
                value={shown.value}
                tabIndex={-1}
                className={cn('flex w-64 flex-col', shown.className)}
              >
                {!shown.titled && (
                  <PopoverTitle className='sr-only'>{shown.label}</PopoverTitle>
                )}
                {shown.content}
              </TabsContent>
            </BarPopoverContent>
          </Popover>
        )}
      </Tabs>
    </ElementBarContext>
  );
}

/** The one value a text shows, with no words beside it. */
function textValue(node: PageNode) {
  const parts = node.type === 'text' ? node.links?.text : undefined;
  const [part] = parts ?? [];

  return parts?.length === 1 && isValueLink(part) ? part : undefined;
}

/** How a linked image description shows, with the choices its type fits. */
function DescriptionFormat({
  node,
  onChange,
}: {
  node: Extract<PageNode, { type: 'image' }>;
  onChange: (node: PageNode) => void;
}) {
  const alt = node.links!.alt!;
  const { column } = useLinkedValue(alt);

  return (
    <ValueDisplayInput
      value={alt.display}
      type={column?.type}
      onChange={(display) =>
        onChange({
          ...node,
          links: { ...node.links, alt: { ...alt, display } },
        })
      }
    />
  );
}

/** The ID an image's linked value holds, kept when it is unlinked. */
const assetId = z.uuid();
