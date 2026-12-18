import type { PageNode } from '@texivora/kernel';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  Braces,
  Image,
  Repeat,
  SlidersHorizontal,
  TextQuote,
  Unlink,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import { z } from 'zod';
import { notify } from '../../../-utils/notify';
import { useLinkableVariables } from '../../-hooks/linkable-variables';
import {
  insertValue,
  templateParts,
  unlinkTemplate,
} from '../../-utils/text-template';
import { useTextCaret } from './canvas/caret';
import { useLinkedValue, useValueWords } from './canvas/data';
import { ValueDisplayInput } from './links/display';
import { VariablePicker } from './links/variable-picker';

/** The element's box on the screen, read again as the canvas moves. */
type Measurable = { getBoundingClientRect: () => DOMRect };

/**
 * A narrow bar to the right of the selected element on the canvas, for what it shows
 * from data: values in a text, an image and its description, and the rows a
 * container repeats for. It follows the element as the canvas scrolls,
 * zooms and the element moves, and never takes focus from the canvas.
 */
export function ElementActionBar({
  node,
  anchor,
  onChange,
}: {
  node: PageNode;
  anchor: Measurable;
  onChange: (node: PageNode) => void;
}) {
  const caret = useTextCaret();
  const words = useValueWords();
  const worded =
    node.type === 'text' ||
    (node.type === 'rectangle' && !node.isGroup && !node.operation);

  if (node.parentId === null || (!worded && node.type !== 'image')) {
    return null;
  }

  return (
    <Popover open>
      <PopoverAnchor virtualRef={{ current: anchor }} />
      <PopoverContent
        role='toolbar'
        aria-label='Element actions'
        aria-labelledby={undefined}
        side='right'
        align='start'
        sideOffset={8}
        updatePositionStrategy='always'
        className='w-auto flex-col items-center gap-0.5 overflow-visible rounded-md p-0.5 data-[state=open]:animate-none'
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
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
        {node.type === 'rectangle' && !node.isGroup && !node.operation && (
          <ListSelect node={node} onChange={onChange} />
        )}
        {node.type === 'image' && (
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

              onChange({
                ...node,
                ...(asset.success && { assetId: asset.data }),
                ...(description !== undefined && { alt: description }),
                links,
              });
            }}
          >
            <Unlink />
          </BarButton>
        )}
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
      <PopoverContent side='right' align='start' className='w-56 gap-2 p-3'>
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
      </PopoverContent>
    </Popover>
  );
}

/** The ID an image's linked value holds, kept when it is unlinked. */
const assetId = z.uuid();

/** One icon of the bar, named by its tooltip; filled while it links data. */
function BarButton({
  label,
  active = false,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant={active ? 'secondary' : 'ghost'}
          aria-label={label}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side='right'>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Until components can be filled, a container repeats for a list's rows. */
function ListSelect({
  node,
  onChange,
}: {
  node: Extract<PageNode, { type: 'rectangle' }>;
  onChange: (node: PageNode) => void;
}) {
  const variables = useLinkableVariables();
  const lists = variables.filter((item) => item.shape === 'list');
  const current = node.links?.list?.variable;

  return (
    <Select
      value={current ?? 'none'}
      onValueChange={(next) =>
        onChange({
          ...node,
          links: {
            ...node.links,
            list: next === 'none' ? undefined : { variable: next },
          },
        })
      }
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <SelectTrigger
            size='sm'
            aria-label='Repeat contents for'
            className={cn(
              'size-6 justify-center border-0 p-0 shadow-none data-[size=sm]:h-6 [&>svg:last-child]:hidden',
              current && 'bg-secondary',
            )}
          >
            <Repeat className='size-3.5' />
            <span className='sr-only'>
              <SelectValue />
            </span>
          </SelectTrigger>
        </TooltipTrigger>
        <TooltipContent side='right'>Repeat contents for</TooltipContent>
      </Tooltip>
      <SelectContent>
        <SelectItem value='none'>Do not repeat</SelectItem>
        {current && !lists.some(({ variable }) => variable.id === current) && (
          <SelectItem value={current}>Missing variable</SelectItem>
        )}
        {lists.map(({ variable }) => (
          <SelectItem key={variable.id} value={variable.id}>
            {variable.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
