import type { PageNode, ValueLink } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { ChevronDown, Trash2, Unlink } from 'lucide-react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import {
  editedTemplate,
  type WordedNode,
  withTemplate,
} from '../../../-utils/text-template';
import { ValueDisplayInput } from '../links/display';
import { VariablePicker } from '../links/variable-picker';
import { useLinkedValue } from './data';

/**
 * A selected text's words with each linked value as a chip. Clicking a chip
 * opens its settings: which value it shows and how.
 */
export function LinkedWords({
  node,
  onChange,
}: {
  node: WordedNode;
  onChange: (node: PageNode) => void;
}) {
  const template = editedTemplate(node);

  return template.map((part, index) =>
    typeof part === 'string' ? (
      part
    ) : (
      <ValueChip
        // Parts keep their place while the text is the same.
        key={index}
        link={part}
        onChange={(link) =>
          onChange(
            withTemplate(
              node,
              template.map((item, at) => (at === index ? (link ?? '') : item)),
            ),
          )
        }
      />
    ),
  );
}

function ValueChip({
  link,
  onChange,
}: {
  link: ValueLink;
  /** A value, words in its place, or nothing. */
  onChange: (part: ValueLink | string | undefined) => void;
}) {
  const { column, text } = useLinkedValue(link);
  const variables = useLinkableVariables();
  const variable = variables.find((item) => item.variable.id === link.variable);
  const name = `${variable?.variable.name ?? 'Missing variable'} › ${column?.name ?? link.column}`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          aria-label={`Value ${name}`}
          data-value-chip=''
          className='pointer-events-auto inline h-auto rounded-sm bg-primary/10 px-0.5 py-0 align-baseline font-[inherit] text-[length:inherit] leading-[inherit] text-inherit underline decoration-primary/60 decoration-dotted underline-offset-2 hover:bg-primary/20'
          onPointerDown={(event) => event.stopPropagation()}
        >
          {text ?? column?.name ?? 'Missing value'}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        // It slides in by 8px, and must not cover the chip meanwhile, or the
        // second click of a double-click lands on it instead.
        sideOffset={12}
        className='w-56 gap-2 p-3 text-xs'
      >
        <PopoverHeader className='flex-row items-center justify-between'>
          <PopoverTitle className='text-xs'>Linked value</PopoverTitle>
          <Button
            type='button'
            variant='ghost'
            size='icon-xs'
            aria-label='Unlink value'
            title='Unlink, keeping the words it shows'
            onClick={() => onChange(text ?? '')}
          >
            <Unlink />
          </Button>
        </PopoverHeader>
        <VariablePicker
          label='Change value'
          value={link}
          onPick={(next) =>
            onChange(
              next && {
                ...next,
                // A column of another type cannot use this one's choices.
                ...(link.display &&
                  variables
                    .find((item) => item.variable.id === next.variable)
                    ?.columns.find((item) => item.key === next.column)?.type ===
                    column?.type && { display: link.display }),
              },
            )
          }
        >
          <Button
            type='button'
            variant='outline'
            size='sm'
            aria-label='Change value'
            className='h-7 w-full justify-between px-2 text-xs'
          >
            <span className='truncate'>{name}</span>
            <ChevronDown />
          </Button>
        </VariablePicker>
        <ValueDisplayInput
          value={link.display}
          type={column?.type}
          onChange={(display) => onChange({ ...link, display })}
        />
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='h-7 justify-start px-2 text-xs text-destructive'
          onClick={() => onChange(undefined)}
        >
          <Trash2 />
          Remove value
        </Button>
      </PopoverContent>
    </Popover>
  );
}
