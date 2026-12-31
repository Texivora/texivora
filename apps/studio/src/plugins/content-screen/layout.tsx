import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useId } from 'react';
import {
  EditBar,
  EditPreview,
  EditsLayout,
  EditsList,
} from '../../routes/_studio/projects/-components/drafts/edits/layout';
import {
  DraftArea,
  DraftSite,
} from '../../routes/_studio/projects/-components/drafts/layout';
import { SitePreviewSkeleton } from '../../routes/_studio/projects/-components/site-preview';

/** The form beside the page that it changes, or above it on phones. */
export function ContentLayout({
  className,
  ...props
}: ComponentProps<typeof EditsLayout>) {
  return (
    <EditsLayout
      className={cn('md:grid-cols-[22rem_minmax(0,1fr)]', className)}
      {...props}
    />
  );
}

export function ContentForm({ className, ...props }: ComponentProps<'form'>) {
  return (
    <form
      className={cn('flex min-h-0 flex-col gap-4 max-md:shrink-0', className)}
      {...props}
    />
  );
}

/** Its fields, which scroll below the button that saves them. */
export function ContentFields({
  className,
  ...props
}: ComponentProps<typeof EditsList>) {
  return (
    <EditsList
      className={cn(
        // Room for the outline of a field that someone writes in.
        '-mx-1 space-y-6 px-1 pb-24 max-md:pb-2 md:flex-1 md:pr-2',
        className,
      )}
      {...props}
    />
  );
}

export function ContentGroup({
  title,
  className,
  children,
  ...props
}: ComponentProps<'section'> & { title: string }) {
  const id = useId();

  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={cn('space-y-4', className)}
      {...props}
    >
      {title && (
        <h2
          id={id}
          className='truncate text-xs font-medium text-muted-foreground'
        >
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

// More than most screens show; the form clips the rest.
const fields = Array.from({ length: 10 }, (_, field) => `field-${field}`);

/** The fields of a page that are not there yet. */
export function ContentFieldsSkeleton() {
  return (
    <ContentFields
      role='status'
      aria-label='Loading the content'
      className='overflow-hidden'
    >
      <div className='space-y-4'>
        <div className='flex h-4 items-center'>
          <Skeleton className='h-3 w-24' />
        </div>
        {fields.map((field) => (
          <div key={field} className='space-y-3'>
            <div className='flex h-5 items-center'>
              <Skeleton className='h-3.5 w-20' />
            </div>
            <Skeleton className='h-16 w-full rounded-md' />
          </div>
        ))}
      </div>
    </ContentFields>
  );
}

export function ContentPreviewSkeleton() {
  return (
    <EditPreview>
      <DraftSite>
        <SitePreviewSkeleton role='status' aria-label='Loading the page' />
      </DraftSite>
    </EditPreview>
  );
}

/** The whole screen while it loads. */
export function ContentSkeleton() {
  return (
    <DraftArea>
      <ContentLayout>
        <div className='flex min-h-0 flex-col gap-4 max-md:shrink-0'>
          <EditBar>
            <Skeleton className='h-9 min-w-0 flex-1 rounded-md' />
            <Button disabled>Save</Button>
          </EditBar>
          <ContentFieldsSkeleton />
        </div>
        <ContentPreviewSkeleton />
      </ContentLayout>
    </DraftArea>
  );
}
