import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Globe, ImageIcon, X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

/** What a preview shows, with the project's own words where nothing is chosen. */
export type Shown = {
  title: string;
  description: string;
  /** Where the images are, if there are any. */
  icon: string | undefined;
  image: string | undefined;
  isListed: boolean;
  address: string;
};

function SiteIcon({ icon }: Pick<Shown, 'icon'>) {
  return icon ? (
    <img src={icon} alt='' className='size-4 shrink-0 object-contain' />
  ) : (
    <Globe className='size-4 shrink-0 text-muted-foreground' />
  );
}

function Preview({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className='space-y-2'>
      <figcaption className='text-xs text-muted-foreground'>{label}</figcaption>
      {children}
    </figure>
  );
}

function Tab({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className='overflow-hidden rounded-lg border bg-muted px-2 pt-2'>
      <div
        className={cn(
          'flex h-9 max-w-60 items-center gap-2 rounded-t-md border border-b-0 bg-background px-3 text-xs',
          className,
        )}
        {...props}
      />
    </div>
  );
}

function SearchResult({ title, description, icon, address }: Shown) {
  return (
    <div className='space-y-1'>
      <div className='flex min-w-0 items-center gap-2 text-xs text-muted-foreground'>
        <SiteIcon icon={icon} />
        <span className='truncate'>{address}</span>
      </div>
      <p className='truncate text-lg text-info'>{title}</p>
      <p className='line-clamp-2 text-sm text-muted-foreground'>
        {description || 'Search engines choose some text from the page.'}
      </p>
    </div>
  );
}

function LinkCard({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('overflow-hidden rounded-lg border bg-card', className)}
      {...props}
    />
  );
}

function SharedLink({ title, description, image, address }: Shown) {
  return (
    <LinkCard>
      {image ? (
        <img
          src={image}
          alt=''
          className='aspect-[1.91] w-full border-b object-cover'
        />
      ) : (
        <div className='flex aspect-[1.91] items-center justify-center border-b bg-muted'>
          <ImageIcon className='size-6 text-muted-foreground' />
        </div>
      )}
      <div className='space-y-0.5 px-4 py-3'>
        <p className='truncate text-xs text-muted-foreground'>{address}</p>
        <p className='truncate text-sm font-medium'>{title}</p>
        {description && (
          <p className='line-clamp-2 text-xs text-muted-foreground'>
            {description}
          </p>
        )}
      </div>
    </LinkCard>
  );
}

function PreviewLayout({
  tab,
  search,
  link,
  ...props
}: ComponentProps<'div'> & {
  tab: ReactNode;
  search: ReactNode;
  link: ReactNode;
}) {
  return (
    <div className='mx-auto max-w-md space-y-8' {...props}>
      <Preview label='Browser tab'>{tab}</Preview>
      <Preview label='Search result'>{search}</Preview>
      <Preview label='Shared link'>{link}</Preview>
    </div>
  );
}

/** How a site looks in a browser, in search results and where it is shared. */
export function Previews(shown: Shown) {
  const { title, icon, isListed } = shown;

  return (
    <PreviewLayout
      tab={
        <Tab>
          <SiteIcon icon={icon} />
          <span className='truncate'>{title}</span>
          <X className='ml-auto size-3 shrink-0 text-muted-foreground' />
        </Tab>
      }
      search={
        isListed ? (
          <SearchResult {...shown} />
        ) : (
          <p className='text-sm text-muted-foreground'>
            Search engines leave this site out.
          </p>
        )
      }
      link={<SharedLink {...shown} />}
    />
  );
}

/** The same for one page, beside its settings. */
export function PagePreviews(shown: Shown) {
  return (
    <div className='space-y-3'>
      {shown.isListed && (
        <Preview label='Search result'>
          <SearchResult {...shown} />
        </Preview>
      )}
      <Preview label='Shared link'>
        <SharedLink {...shown} />
      </Preview>
    </div>
  );
}

export function PreviewsSkeleton() {
  return (
    <PreviewLayout
      aria-hidden='true'
      tab={
        <Tab>
          <Skeleton className='size-4 shrink-0' />
          <Skeleton className='h-3 w-24' />
          <X className='ml-auto size-3 shrink-0 text-muted-foreground' />
        </Tab>
      }
      search={
        <div className='space-y-1'>
          <div className='flex h-4 items-center gap-2'>
            <Skeleton className='size-4 shrink-0' />
            <Skeleton className='h-3 w-32' />
          </div>
          <div className='flex h-7 items-center'>
            <Skeleton className='h-4 w-48' />
          </div>
          <div className='flex h-5 items-center'>
            <Skeleton className='h-3.5 w-full' />
          </div>
        </div>
      }
      link={
        <LinkCard>
          <Skeleton className='aspect-[1.91] w-full rounded-none border-b' />
          <div className='space-y-0.5 px-4 py-3'>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-32' />
            </div>
            <div className='flex h-5 items-center'>
              <Skeleton className='h-3.5 w-24' />
            </div>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-40' />
            </div>
          </div>
        </LinkCard>
      }
    />
  );
}
