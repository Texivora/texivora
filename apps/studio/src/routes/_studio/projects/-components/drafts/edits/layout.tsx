import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, type ReactNode, useId } from 'react';

/** The changes beside the one being looked at, or above it on phones. */
export function EditsLayout({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 max-md:overflow-y-auto md:grid md:grid-cols-[18rem_minmax(0,1fr)]',
        className,
      )}
      {...props}
    />
  );
}

export function EditsList({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'space-y-3 text-sm max-md:shrink-0 md:min-h-0 md:overflow-y-auto',
        className,
      )}
      {...props}
    />
  );
}

function EditItems({ className, ...props }: ComponentProps<'ul'>) {
  return <ul className={cn('space-y-2', className)} {...props} />;
}

/** The changes of one kind under its name. */
export function EditGroup({
  title,
  description,
  children,
}: {
  title: string;
  description?: string | undefined;
  children: ReactNode;
}) {
  const id = useId();

  return (
    <section aria-labelledby={id} className='space-y-2'>
      <h2 id={id} className='text-xs font-medium text-muted-foreground'>
        {title}
      </h2>
      {description && <p className='text-xs'>{description}</p>}
      <EditItems>{children}</EditItems>
    </section>
  );
}

/** One change. The one that shows stands out. */
export function EditItem({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn(
        'space-y-2 rounded-lg border p-3 aria-[current=page]:border-info/60 aria-[current=page]:bg-background',
        className,
      )}
      {...props}
    />
  );
}

const editBadges = {
  added: { variant: 'success', label: 'New' },
  changed: { variant: 'info', label: 'Changed' },
  removed: { variant: 'destructive', label: 'Deleted' },
} as const;

/** Says what becomes of something. */
export function EditBadge({ change }: { change: keyof typeof editBadges }) {
  const { variant, label } = editBadges[change];

  return <Badge variant={variant}>{label}</Badge>;
}

/** One of them before or after, under the switch between those. */
export function EditPreview({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-col gap-2 max-md:h-[70dvh] max-md:shrink-0',
        className,
      )}
      {...props}
    />
  );
}

export function EditBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center justify-between gap-2', className)}
      {...props}
    />
  );
}
