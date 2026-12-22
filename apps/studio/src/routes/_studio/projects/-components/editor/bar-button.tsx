import { Button } from '@texivora/ui/components/button';
import { PopoverAnchor, PopoverContent } from '@texivora/ui/components/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import {
  type ComponentProps,
  createContext,
  type RefObject,
  use,
  useRef,
} from 'react';
import { useCanvasViewport } from './canvas/overlay';

export const ElementBarContext = createContext<{
  toolbar: RefObject<HTMLDivElement | null>;
  instance: string;
} | null>(null);

export function BarPopoverContent(
  props: ComponentProps<typeof PopoverContent>,
) {
  const bar = use(ElementBarContext);
  const viewport = useCanvasViewport();
  const panel = useRef<HTMLDivElement>(null);
  const anchor = {
    getBoundingClientRect() {
      const box =
        bar?.toolbar.current?.getBoundingClientRect() ?? new DOMRect();
      const bottom = Math.min(
        window.innerHeight,
        viewport?.getBoundingClientRect().bottom ?? Infinity,
      );

      // Leave room below the toolbar so tall panels scroll without shifting up.
      panel.current?.style.setProperty(
        '--action-panel-height',
        `${Math.max(0, bottom - box.top - 8)}px`,
      );

      return box;
    },
  };

  return (
    <>
      {bar && <PopoverAnchor virtualRef={{ current: anchor }} />}
      <PopoverContent
        {...(bar && {
          side: 'right',
          align: 'start',
          sideOffset: 8,
          collisionPadding: 8,
          updatePositionStrategy: 'always',
        })}
        {...props}
        ref={panel}
        style={
          bar
            ? { ...props.style, maxHeight: 'var(--action-panel-height)' }
            : props.style
        }
      />
    </>
  );
}

/** One icon of the bar, named by its tooltip; filled while it links data. */
export function BarButton({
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
