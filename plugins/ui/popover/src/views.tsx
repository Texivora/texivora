import { type DefinedViews, defineView } from '@texivora/plugin-sdk-react';
import {
  PopoverAnchor,
  PopoverContent,
  Popover as Root,
} from '@texivora/ui/components/popover';
import { type ComponentType, type ReactNode, useRef, useState } from 'react';
import { Popover } from './index';

function PopoverView({
  label,
  trigger: Trigger,
  align = 'center',
  onOpen,
  parts,
  children,
}: {
  label: string;
  trigger: ComponentType<{ isOpen: boolean; onPress: () => unknown }>;
  align?: 'start' | 'center' | 'end' | undefined;
  onOpen?: (() => unknown) | undefined;
  parts: { root: string };
  children?: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const wentElsewhere = useRef(false);

  function toggle(open: boolean) {
    setIsOpen(open);

    if (open) {
      onOpen?.();
    }
  }

  return (
    <Root open={isOpen} onOpenChange={toggle}>
      <PopoverAnchor asChild>
        <span ref={anchor} className='inline-flex shrink-0'>
          <Trigger isOpen={isOpen} onPress={() => toggle(!isOpen)} />
        </span>
      </PopoverAnchor>
      <PopoverContent
        aria-label={label}
        aria-labelledby={undefined}
        align={align}
        className={parts.root}
        onClick={({ target }) => {
          // What it leads to is behind it.
          if (target instanceof Element && target.closest('a[href]')) {
            setIsOpen(false);
          }
        }}
        onInteractOutside={(event) => {
          // Pressing it again closes it, which would open it once more.
          if (anchor.current?.contains(event.target as Node)) {
            event.preventDefault();
          } else {
            wentElsewhere.current = true;
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();

          // What someone pressed instead keeps the focus.
          if (!wentElsewhere.current) {
            anchor.current?.querySelector<HTMLElement>('button, a')?.focus();
          }

          wentElsewhere.current = false;
        }}
      >
        {children}
      </PopoverContent>
    </Root>
  );
}

/** What draws the parts that are more than elements, for the host. */
export const views: readonly DefinedViews[] = [
  defineView(Popover, PopoverView),
];
