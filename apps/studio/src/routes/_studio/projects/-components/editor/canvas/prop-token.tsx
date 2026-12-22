import type { FilledProp, PropLink, ValueDisplay } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Trash2 } from 'lucide-react';
import { type PointerEvent, use, useState } from 'react';
import { withSample } from '../../../-utils/component-props';
import { withCopyValue } from '../../../-utils/open-copy';
import { CopyDesignContext } from '../components/copy-design';
import { useComponentProps } from '../components/use-component-props';
import { PropInput } from '../components/value-input';
import { ValueDisplayInput } from '../links/display';
import { usePageSource } from '../states/source';
import { useLinkedValue } from './data';
import { PropBadge } from './prop-badge';
import { useTokenViews } from './token-view';
import { TokenViewControl } from './token-view-control';

type TokenProps = {
  drawn: FilledProp;
  /** Changes how the prop is shown, or takes it out of the text. */
  onChange?: ((link: PropLink | undefined) => void) | undefined;
  link: PropLink | undefined;
};

/**
 * A prop in a text on the canvas. It is not words to edit: clicking it in a
 * selected text opens its settings.
 */
export function PropToken({ drawn, link, onChange }: TokenProps) {
  const [open, setOpen] = useState(false);
  const mapped = typeof drawn.value === 'object';
  const badge = mapped ? (
    <MappedBadge drawn={drawn} />
  ) : (
    <WordsBadge drawn={drawn} words={drawn.value as string | undefined} />
  );

  if (!onChange || !link) {
    return badge;
  }

  // Pressing a prop can also drag its text, which may be nothing but the
  // prop, so the settings open only where the pointer stayed in place. The
  // canvas captures the pointer, so its release is heard on the window.
  function pressed(start: PointerEvent) {
    if (start.button !== 0) {
      return;
    }

    window.addEventListener(
      'pointerup',
      (end) => {
        if (
          Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) <
          4
        ) {
          setOpen((shown) => !shown);
        }
      },
      { once: true },
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          aria-label={`Prop ${drawn.name}`}
          className='pointer-events-auto inline h-auto rounded-none p-0 align-baseline font-[inherit] text-[length:inherit] leading-[inherit] whitespace-pre-wrap text-inherit hover:bg-transparent'
          onPointerDown={pressed}
          onClick={(event) => {
            // The pointer is followed in `pressed`; this is the keyboard's.
            if (event.detail > 0) {
              event.preventDefault();
            }
          }}
        >
          {badge}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        // Leaves the badge clear while it slides in, for double-clicks.
        sideOffset={12}
        className='w-56 gap-2 p-3 text-xs'
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <PropSettings drawn={drawn} link={link} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}

/** A prop that a column fills, read for the row it is drawn in. */
function MappedBadge({ drawn }: { drawn: FilledProp }) {
  const { text } = useLinkedValue(
    drawn.value as Exclude<FilledProp['value'], string | undefined>,
  );

  return <WordsBadge drawn={drawn} words={text} />;
}

function WordsBadge({
  drawn,
  words,
}: {
  drawn: FilledProp;
  words: string | undefined;
}) {
  const { viewOf } = useTokenViews();

  return (
    <PropBadge
      name={drawn.name}
      words={
        (viewOf({ prop: drawn.prop }) === 'sample' &&
          (words || drawn.sample)) ||
        drawn.name
      }
    />
  );
}

function PropSettings({
  drawn,
  link,
  onChange,
}: Required<Pick<TokenProps, 'drawn'>> & {
  link: PropLink;
  onChange: (link: PropLink | undefined) => void;
}) {
  const page = usePageSource();
  const { props, design, setProps } = useComponentProps(page?.document);
  const copyDesign = use(CopyDesignContext);
  const prop = props.find((item) => item.id === drawn.prop);
  const copy = page?.document.nodes.find(
    (node) => node.type === 'component' && node.id === copyDesign?.copyId,
  );

  return (
    <>
      <PopoverHeader className='flex-row items-center justify-between'>
        <PopoverTitle className='truncate text-xs'>{drawn.name}</PopoverTitle>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          aria-label={`Remove ${drawn.name} from this text`}
          title='Remove from this text'
          className='hover:text-destructive'
          onClick={() => onChange(undefined)}
        >
          <Trash2 />
        </Button>
      </PopoverHeader>
      <TokenViewControl token={{ prop: drawn.prop }} />
      {prop && design && (
        <PropInput
          component={design}
          prop={{ ...prop, name: 'Sample' }}
          value={prop.sample ?? ''}
          onChange={(sample) =>
            setProps(
              props.map((item) =>
                item.id === prop.id ? withSample(item, sample) : item,
              ),
            )
          }
        />
      )}
      {prop &&
        design &&
        copy?.type === 'component' &&
        !copy.fill?.props[prop.id] && (
          <PropInput
            component={design}
            prop={{ ...prop, name: 'Value in this copy' }}
            value={copy.props?.[prop.id] ?? ''}
            onChange={(value) => {
              const latest = page?.latest();

              latest?.commit({
                ...latest.document,
                nodes: latest.document.nodes.map((node) =>
                  node.type === 'component' && node.id === copy.id
                    ? withCopyValue(node, prop, prop.id, value)
                    : node,
                ),
              });
            }}
          />
        )}
      <ValueDisplayInput
        value={link.display}
        type='text'
        onChange={(display: ValueDisplay) => onChange({ ...link, display })}
      />
    </>
  );
}
