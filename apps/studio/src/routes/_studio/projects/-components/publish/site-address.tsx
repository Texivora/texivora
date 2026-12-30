import { Badge } from '@texivora/ui/components/badge';
import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';

/** Where a site is, and whether it can be opened there. */
export function SiteAddress({
  url,
  live,
  children,
}: {
  url: string;
  live: boolean;
  /** What can be done with the address, beside it. */
  children?: ReactNode;
}) {
  const name = url.replace(/^https:\/\//, '');

  return (
    <div className='flex min-w-0 items-center justify-between gap-2 text-sm'>
      <div className='flex min-w-0 items-center gap-1'>
        {live ? (
          <a
            href={url}
            target='_blank'
            rel='noreferrer'
            className='inline-flex min-w-0 items-center gap-1 font-medium underline-offset-4 hover:underline'
          >
            <span className='truncate'>{name}</span>
            <ExternalLink className='size-3.5 shrink-0' />
          </a>
        ) : (
          <span className='truncate text-muted-foreground'>{name}</span>
        )}
        {children}
      </div>
      {live ? (
        <Badge variant='success'>Live</Badge>
      ) : (
        <Badge variant='secondary'>Not published</Badge>
      )}
    </div>
  );
}
