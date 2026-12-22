import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { type PageNode, repeatedVariable } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Braces,
  Image,
  Rows3,
  SlidersHorizontal,
  TextQuote,
  Unlink,
} from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { z } from 'zod';
import { notify } from '../../../-utils/notify';
import {
  insertValue,
  templateParts,
  unlinkTemplate,
} from '../../-utils/text-template';
import { BarButton, BarPopoverContent, ElementBarContext } from './bar-button';
import { useTextCaret } from './canvas/caret';
import { useLinkedValue, useValueWords } from './canvas/data';
import { useCanvasViewport } from './canvas/overlay';
import { ComponentActions } from './components/bar';
import { ValueDisplayInput } from './links/display';
import { VariablePicker } from './links/variable-picker';
import { ElementStatesMenu } from './states/menu';
import { usePageSource } from './states/source';

/** The element's box on the screen, read again as the canvas moves. */
type Measurable = { getBoundingClientRect: () => DOMRect };

/**
 * A narrow bar to the right of the selected element on the canvas, for what it shows
 * from data: values in a text, an image and its description, what fills a
 * copy of a component, and its states. It follows the element as the canvas scrolls,
 * zooms and the element moves, and never takes focus from the canvas.
 */
export function ElementActionBar({
  node,
  anchor,
  instance,
  propsEditor,
  onChange,
}: {
  node: PageNode;
  anchor: Measurable;
  instance: string;
  propsEditor?: { open: boolean; content: ReactNode } | undefined;
  onChange: (node: PageNode) => void;
}) {
  const toolbar = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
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
  const words = useValueWords();
  const stated = usePageSource() !== null;
  const root = node.parentId === null;
  const worded =
    !root &&
    (node.type === 'text' ||
      (node.type === 'rectangle' && !node.isGroup && !node.operation));
  const image = !root && node.type === 'image';

  if (!worded && !image && !stated) {
    return null;
  }

  return (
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
        <ElementBarContext value={{ toolbar, instance }}>
          {worded && (
            <VariablePicker
              label='Insert value'
              onPick={(link) => {
                if (!link) {
                  return;
                }

                const next = insertValue(node, link, caret.current);

                if (next) {
                  onChange(next);
                } else {
                  notify.error(
                    'Value not added',
                    `A text holds at most ${templateParts} words and values.`,
                  );
                }
              }}
            >
              <BarButton label='Insert value'>
                <Braces />
              </BarButton>
            </VariablePicker>
          )}
          {image && node.type === 'image' && (
            <>
              <VariablePicker
                label='Link image'
                types={['image']}
                value={node.links?.image}
                onPick={(image) =>
                  onChange({ ...node, links: { ...node.links, image } })
                }
              >
                <BarButton label='Link image' active={!!node.links?.image}>
                  <Image />
                </BarButton>
              </VariablePicker>
              <VariablePicker
                label='Link description'
                value={node.links?.alt}
                onPick={(alt) =>
                  onChange({ ...node, links: { ...node.links, alt } })
                }
              >
                <BarButton label='Link description' active={!!node.links?.alt}>
                  <TextQuote />
                </BarButton>
              </VariablePicker>
            </>
          )}
          {worded && node.links?.text && (
            <BarButton
              label='Unlink values'
              onClick={() => onChange(unlinkTemplate(node, words))}
            >
              <Unlink />
            </BarButton>
          )}
          {node.type === 'image' && node.links?.alt && (
            <DescriptionFormat node={node} onChange={onChange} />
          )}
          {node.type === 'image' && (node.links?.image || node.links?.alt) && (
            <BarButton
              label='Unlink image'
              onClick={() => {
                const { image, alt, ...links } = node.links ?? {};
                const asset = assetId.safeParse(image && words(image));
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
              label={collapsed ? 'Show repeated items' : 'Hide repeated items'}
              active={collapsed}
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
          {propsEditor && (
            <Popover
              open={propsEditor.open}
              onOpenChange={(open) =>
                void navigate({
                  to: '.',
                  resetScroll: false,
                  search: (previous) => ({
                    ...previous,
                    propsPanel: open ? true : undefined,
                  }),
                })
              }
            >
              <PopoverTrigger asChild>
                <BarButton label='Props' active={propsEditor.open}>
                  <Braces />
                </BarButton>
              </PopoverTrigger>
              <BarPopoverContent
                className='w-72 gap-0 p-0'
                onOpenAutoFocus={(event) => event.preventDefault()}
              >
                <PopoverTitle className='sr-only'>Props</PopoverTitle>
                {propsEditor.content}
              </BarPopoverContent>
            </Popover>
          )}
          <ComponentActions node={node} />
          <ElementStatesMenu node={node} />
        </ElementBarContext>
      </PopoverContent>
    </Popover>
  );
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
    <Popover>
      <PopoverTrigger asChild>
        <BarButton label='Format description'>
          <SlidersHorizontal />
        </BarButton>
      </PopoverTrigger>
      <BarPopoverContent className='w-56 gap-2 p-3'>
        <PopoverHeader>
          <PopoverTitle className='text-xs'>Description</PopoverTitle>
        </PopoverHeader>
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
      </BarPopoverContent>
    </Popover>
  );
}

/** The ID an image's linked value holds, kept when it is unlinked. */
const assetId = z.uuid();
