import { cn } from '@texivora/ui/lib/utils';
import { Fragment } from 'react';
import { useFeedback } from './context';

function FeedbackStatusMessage({
  className,
  ...props
}: React.ComponentProps<'p'>) {
  const { status } = useFeedback();

  return (
    <p
      role='status'
      aria-live='polite'
      className={cn(
        'text-xs/relaxed empty:hidden',
        status?.tone === 'success' && 'text-emerald-700 dark:text-emerald-300',
        status?.tone === 'error' && 'text-destructive',
        status?.tone === 'info' && 'text-muted-foreground',
        className,
      )}
      {...props}
    >
      {status?.message}
      {status?.links?.map((link) => (
        <Fragment key={link.href}>
          {' '}
          <a
            href={link.href}
            target='_blank'
            rel='noreferrer'
            className='text-foreground underline underline-offset-4'
          >
            {link.label}
          </a>
        </Fragment>
      ))}
    </p>
  );
}

export { FeedbackStatusMessage };
