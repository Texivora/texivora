import { cn } from '@texivora/ui/lib/utils';
import { ChevronRight } from 'lucide-react';
import { Accordion as Primitive, Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

/** Parts that open in place, one at a time with `type='single'`. */
export function Accordion(props: ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root data-slot='accordion' {...props} />;
}

export function AccordionItem(props: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item data-slot='accordion-item' {...props} />;
}

/** Opens its item, and has an arrow that turns with it. */
export function AccordionTrigger({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Header className='flex'>
      <Primitive.Trigger
        data-slot='accordion-trigger'
        className={cn(
          'group flex min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-md text-left text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50',
          className,
        )}
        {...props}
      >
        {/* What `asChild` draws gets the arrow too. */}
        <Slot.Slottable>{children}</Slot.Slottable>
        <ChevronRight className='size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-90' />
      </Primitive.Trigger>
    </Primitive.Header>
  );
}

export function AccordionContent({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Content
      data-slot='accordion-content'
      // Room at the sides, so that what moves does not cut off a focus ring.
      className='-mx-1 overflow-hidden px-1 data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down'
      {...props}
    >
      <div className={className}>{children}</div>
    </Primitive.Content>
  );
}
