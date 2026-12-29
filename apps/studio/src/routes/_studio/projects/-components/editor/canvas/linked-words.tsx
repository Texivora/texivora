import {
  drawnLinkWords,
  type FilledPart,
  isPropLink,
  isValueLink,
  type PageNode,
  type ValueLink,
} from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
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
  type TemplatePart,
  type WordedNode,
  withTemplate,
} from '../../../-utils/text-template';
import { ValueDisplayInput } from '../links/display';
import { VariablePicker } from '../links/variable-picker';
import { useLinkedValue } from './data';
import { LinkToken } from './link-token';
import { PropToken } from './prop-token';
import { useTokenViews } from './token-view';
import { TokenViewControl } from './token-view-control';

/**
 * A text's words with each linked value and prop as a piece of its own. In a
 * selected text, clicking a piece opens its settings.
 */
export function LinkedWords({
  node,
  drawn,
  onChange,
}: {
  node: WordedNode;
  /** The pieces as they are drawn, one for each of the text's own. */
  drawn: FilledPart[];
  /** Left out, the pieces are only shown. */
  onChange?: ((node: PageNode) => void) | undefined;
}) {
  const template = editedTemplate(node);

  function change(index: number) {
    return (part: TemplatePart | undefined) =>
      onChange?.(
        withTemplate(
          node,
          template.map((item, at) => (at === index ? (part ?? '') : item)),
        ),
      );
  }

  // Parts keep their place while the text is the same.
  return drawn.map((part, index) => {
    const own = template[index];
    const save = onChange && change(index);

    return (
      <span key={index} data-text-part={index}>
        <LinkedPart drawn={part} own={own} onChange={save} />
      </span>
    );
  });
}

function LinkedPart({
  drawn,
  own,
  onChange,
}: {
  drawn: FilledPart;
  /** The text's own piece it is drawn from. */
  own: TemplatePart | undefined;
  onChange: ((part: TemplatePart | undefined) => void) | undefined;
}) {
  if (typeof drawn === 'string') {
    return drawn;
  }

  if ('prop' in drawn) {
    return (
      <PropToken
        drawn={drawn}
        link={isPropLink(own) ? own : undefined}
        onChange={onChange}
      />
    );
  }

  if (isValueLink(drawn)) {
    return <ValueChip link={drawn} onChange={onChange} />;
  }

  return onChange ? (
    <LinkToken link={drawn} onChange={onChange} />
  ) : (
    <span className='whitespace-pre-line underline'>
      {drawnLinkWords(drawn.words)}
    </span>
  );
}

function ValueChip({
  link,
  onChange,
}: {
  link: ValueLink;
  /** Takes a value, words in its place, or nothing. */
  onChange: ((part: ValueLink | string | undefined) => void) | undefined;
}) {
  const { viewOf } = useTokenViews();
  const { column, text } = useLinkedValue(link);
  const variables = useLinkableVariables();
  const variable = variables.find((item) => item.variable.id === link.variable);
  const name = `${variable?.variable.name ?? 'Missing variable'} › ${column?.name ?? link.column}`;

  const label = column?.name ?? 'Missing value';
  const named = viewOf(link) === 'name';
  const words = named ? (
    <Badge
      variant='outline'
      title={name}
      className='inline rounded-[0.3em] border-dashed border-primary/40 px-[0.3em] py-0 font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-wrap text-inherit'
    >
      {label}
    </Badge>
  ) : (
    (text ?? label)
  );

  if (!onChange) {
    return words;
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          aria-label={`Value ${name}`}
          data-value-chip=''
          className='pointer-events-auto inline h-auto rounded-sm bg-primary/10 px-0.5 py-0 text-left align-baseline font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-wrap text-inherit underline decoration-primary/60 decoration-dotted underline-offset-2 hover:bg-primary/20'
          onPointerDown={(event) => event.stopPropagation()}
        >
          {words}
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
        <TokenViewControl token={link} />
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
