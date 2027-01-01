import { findSource } from '@texivora/editor-plugin/sources';
import {
  drawnLinkWords,
  type FilledPart,
  isPropLink,
  isValueLink,
  isValueSource,
  type PageNode,
  type ValueLink,
  type ValueSource,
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
import { ChevronDown, SlidersHorizontal, Trash2, Unlink } from 'lucide-react';
import { useState } from 'react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { useQueryDock } from '../../../-hooks/query-dock';
import { useValueSources } from '../../../-hooks/value-sources';
import { sourceIndex } from '../../../-utils/element-places';
import {
  editedTemplate,
  type TemplatePart,
  type WordedNode,
  withTemplate,
} from '../../../-utils/text-template';
import { ValueDisplayInput } from '../links/display';
import { VariablePicker } from '../links/variable-picker';
import { useGivenText, useLinkedValue } from './data';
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
  const dock = useQueryDock();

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
        <LinkedPart
          drawn={part}
          own={own}
          onSetUp={
            isValueSource(own)
              ? (source) =>
                  dock.openValue({
                    element: node.id,
                    place: 'text',
                    field: String(sourceIndex(template, index)),
                    source,
                  })
              : undefined
          }
          onChange={save}
        />
      </span>
    );
  });
}

function LinkedPart({
  drawn,
  own,
  onSetUp,
  onChange,
}: {
  drawn: FilledPart;
  /** The text's own piece it is drawn from. */
  own: TemplatePart | undefined;
  /** Opens where a value from a plugin is set up. */
  onSetUp: ((source: string) => void) | undefined;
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

  if (isValueSource(drawn)) {
    return <GivenChip source={drawn} onSetUp={onSetUp} onChange={onChange} />;
  }

  return onChange ? (
    <LinkToken link={drawn} onChange={onChange} />
  ) : (
    <span className='whitespace-pre-line underline'>
      {drawnLinkWords(drawn.words)}
    </span>
  );
}

const chipClass =
  'pointer-events-auto inline h-auto rounded-sm bg-primary/10 px-0.5 py-0 text-left align-baseline font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-wrap text-inherit underline decoration-primary/60 decoration-dotted underline-offset-2 hover:bg-primary/20';

/** A value by its name, in place of what it is now. */
function NamedValue({ label, title }: { label: string; title: string }) {
  return (
    <Badge
      variant='outline'
      title={title}
      className='inline rounded-[0.3em] border-dashed border-primary/40 px-[0.3em] py-0 font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-wrap text-inherit'
    >
      {label}
    </Badge>
  );
}

/** What a plugin gives a text. Clicking it opens where that is set up. */
function GivenChip({
  source,
  onSetUp,
  onChange,
}: {
  source: ValueSource;
  onSetUp: ((source: string) => void) | undefined;
  /** Takes words in its place, or nothing. */
  onChange: ((part: string | undefined) => void) | undefined;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { viewOf } = useTokenViews();
  const offer = findSource(useValueSources(), source);
  const text = useGivenText(source);
  const label = offer?.label ?? 'Missing plugin';
  const words =
    viewOf(source) === 'name' ? (
      <NamedValue label={label} title={label} />
    ) : (
      text
    );

  if (!onChange) {
    return words;
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          aria-label={`Value from ${label}`}
          data-value-chip=''
          className={chipClass}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {/* It has something to click on, also when it gives nothing. */}
          {words || label}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        sideOffset={12}
        className='w-56 gap-2 p-3 text-xs'
      >
        <PopoverHeader className='flex-row items-center justify-between'>
          <PopoverTitle className='text-xs'>{label}</PopoverTitle>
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
        {offer && onSetUp && (
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='h-7 justify-start px-2 text-xs'
            onClick={() => {
              setIsOpen(false);
              onSetUp(offer.id);
            }}
          >
            <SlidersHorizontal />
            Set up
          </Button>
        )}
        <RemoveValue onRemove={() => onChange(undefined)} />
      </PopoverContent>
    </Popover>
  );
}

function RemoveValue({ onRemove }: { onRemove: () => void }) {
  return (
    <Button
      type='button'
      variant='ghost'
      size='sm'
      className='h-7 justify-start px-2 text-xs text-destructive'
      onClick={onRemove}
    >
      <Trash2 />
      Remove value
    </Button>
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
    <NamedValue label={label} title={name} />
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
          className={chipClass}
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
        <RemoveValue onRemove={() => onChange(undefined)} />
      </PopoverContent>
    </Popover>
  );
}
