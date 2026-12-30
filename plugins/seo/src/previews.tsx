import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Globe, ImageIcon } from 'lucide-react';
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

function SiteIcon({
  icon,
  className,
}: Pick<Shown, 'icon'> & { className?: string }) {
  return icon ? (
    <img
      src={icon}
      alt=''
      className={cn('size-4 shrink-0 object-contain', className)}
    />
  ) : (
    <Globe className={cn('size-4 shrink-0 text-muted-foreground', className)} />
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

function PreviewCard({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('overflow-hidden rounded-lg border bg-card', className)}
      {...props}
    />
  );
}

function SearchResult({ title, description, icon, address }: Shown) {
  return (
    <PreviewCard className='space-y-1 p-3'>
      <div className='flex min-w-0 items-center gap-2 text-xs text-muted-foreground'>
        <SiteIcon icon={icon} />
        <span className='truncate'>{address}</span>
      </div>
      <p className='truncate text-base text-info'>{title}</p>
      <p className='line-clamp-2 text-xs text-muted-foreground'>
        {description || 'Search engines choose some text from the page.'}
      </p>
    </PreviewCard>
  );
}

function SharedLink({ title, description, image, address }: Shown) {
  return (
    <PreviewCard>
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
      <div className='space-y-0.5 p-3'>
        <p className='truncate text-xs text-muted-foreground'>{address}</p>
        <p className='truncate text-sm font-medium'>{title}</p>
        {description && (
          <p className='line-clamp-2 text-xs text-muted-foreground'>
            {description}
          </p>
        )}
      </div>
    </PreviewCard>
  );
}

function PreviewLayout({
  tab,
  search,
  link,
  ...props
}: ComponentProps<'section'> & {
  tab: ReactNode;
  search: ReactNode;
  link: ReactNode;
}) {
  return (
    <section className='grid gap-4 @lg/seo:grid-cols-2' {...props}>
      <div className='space-y-4'>
        <Preview label='Browser tab'>{tab}</Preview>
        <Preview label='Search result'>{search}</Preview>
      </div>
      <Preview label='Shared link'>{link}</Preview>
    </section>
  );
}

/** How a site looks in a browser, in search results and where it is shared. */
export function Previews(shown: Shown) {
  const { title, icon, isListed } = shown;

  return (
    <PreviewLayout
      aria-label='Preview'
      tab={
        <PreviewCard className='flex items-center gap-2 px-3 py-2 text-xs'>
          <SiteIcon icon={icon} />
          <span className='truncate'>{title}</span>
        </PreviewCard>
      }
      search={
        isListed ? (
          <SearchResult {...shown} />
        ) : (
          <PreviewCard className='p-3 text-xs text-muted-foreground'>
            Search engines leave this site out.
          </PreviewCard>
        )
      }
      link={<SharedLink {...shown} />}
    />
  );
}

export function PreviewsSkeleton() {
  return (
    <PreviewLayout
      aria-hidden='true'
      tab={
        <PreviewCard className='flex h-[34px] items-center gap-2 px-3'>
          <Skeleton className='size-4 shrink-0' />
          <Skeleton className='h-3 w-24' />
        </PreviewCard>
      }
      search={
        <PreviewCard className='space-y-2 p-3'>
          <Skeleton className='h-3.5 w-32' />
          <Skeleton className='h-4 w-40' />
          <Skeleton className='h-3 w-full' />
        </PreviewCard>
      }
      link={
        <PreviewCard>
          <div className='aspect-[1.91] border-b bg-muted' />
          <div className='space-y-2 p-3'>
            <Skeleton className='h-3 w-32' />
            <Skeleton className='h-3.5 w-24' />
          </div>
        </PreviewCard>
      }
    />
  );
}
