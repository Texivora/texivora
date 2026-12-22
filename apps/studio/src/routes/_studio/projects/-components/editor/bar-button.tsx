import { Button } from '@texivora/ui/components/button';
import { PopoverAnchor, PopoverContent } from '@texivora/ui/components/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { type ComponentProps, type RefObject, use, useRef } from 'react';
import { ElementBarContext } from './bar-context';
import { useCanvasViewport } from './canvas/overlay';

/**
 * A popover beside the action bar, its top in line with the bar's. One opened
 * from another panel names it as `beside`, and goes to that panel's right.
 */
export function BarPopoverContent({
  beside,
  ...props
}: ComponentProps<typeof PopoverContent> & {
  beside?: RefObject<HTMLElement | null>;
}) {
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

      const right = Math.max(
        box.right,
        beside?.current?.getBoundingClientRect().right ?? box.right,
      );

      return new DOMRect(box.x, box.y, right - box.x, box.height);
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
        data-beside-canvas=''
        style={
          bar
            ? { ...props.style, maxHeight: 'var(--action-panel-height)' }
            : props.style
        }
      />
    </>
  );
}

/** One icon of the bar, named by its tooltip. */
export function BarButton({
  label,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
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
