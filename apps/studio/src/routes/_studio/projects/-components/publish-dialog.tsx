import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { siteSlug, slugFromName } from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { ExternalLink } from 'lucide-react';
import { z } from 'zod';
import { publishSite, unpublishSite } from '../../../../server/functions';
import { pagesQueryOptions } from '../-utils/pages';
import {
  hasUnpublishedChanges,
  releasesQueryOptions,
  siteUrl,
} from '../-utils/releases';

const schema = z.object({ siteSlug });

export function PublishDialog({
  project,
  open,
}: {
  project: { id: string; name: string };
  open: boolean;
}) {
  const navigate = useNavigate();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        void navigate({
          to: '.',
          resetScroll: false,
          search: (previous) => ({
            ...previous,
            panel: next ? 'publish' : undefined,
          }),
        });
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Publish</DialogTitle>
          <DialogDescription>
            Publish the saved pages of this project as a website.
          </DialogDescription>
        </DialogHeader>
        {open && <PublishPanel project={project} />}
      </DialogContent>
    </Dialog>
  );
}

function PublishPanel({ project }: { project: { id: string; name: string } }) {
  const queryClient = useQueryClient();
  const releases = useQuery(releasesQueryOptions(project.id));
  // Fresh revisions, so a page saved a moment ago counts as a change.
  const pages = useQuery({ ...pagesQueryOptions(project.id), staleTime: 0 });

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: releasesQueryOptions(project.id).queryKey,
    });
  }

  const publish = useMutation({
    mutationFn: (input: { siteSlug?: string }) =>
      publishSite({ data: { projectId: project.id, ...input } }),
    onSuccess: refresh,
  });
  const unpublish = useMutation({
    mutationFn: () => unpublishSite({ data: { projectId: project.id } }),
    onSuccess: refresh,
  });
  const form = useForm({
    defaultValues: { siteSlug: slugFromName(project.name) },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      await publish.mutateAsync({ siteSlug: value.siteSlug }).catch(() => {});
    },
  });

  if (releases.isPending || pages.isPending) {
    return (
      <p className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Spinner /> Loading
      </p>
    );
  }

  if (releases.isError || pages.isError) {
    return (
      <div role='alert' className='space-y-2 text-sm'>
        <p>Unable to load publishing for this project.</p>
        <Button
          size='sm'
          variant='outline'
          className='cursor-pointer'
          onClick={() => {
            void releases.refetch();
            void pages.refetch();
          }}
        >
          Retry
        </Button>
      </div>
    );
  }

  const { sitesUrl, liveReleaseId } = releases.data;

  if (!sitesUrl) {
    return (
      <p className='text-sm text-muted-foreground'>
        Publishing is not available in this Studio.
      </p>
    );
  }

  const live = releases.data.releases.find(
    (release) => release.id === liveReleaseId,
  );
  const address = releases.data.siteSlug;
  const pending = publish.isPending || unpublish.isPending;
  const error = publish.error ?? unpublish.error;
  const changed = !live || hasUnpublishedChanges(pages.data, live.pages);

  return (
    <div className='min-w-0 space-y-4'>
      {address ? (
        <section aria-label='Site status' className='space-y-3'>
          <div className='flex min-w-0 items-center gap-2'>
            {liveReleaseId ? (
              <Badge>Live</Badge>
            ) : (
              <Badge variant='secondary'>Not published</Badge>
            )}
            {liveReleaseId ? (
              <a
                href={siteUrl(sitesUrl, address)}
                target='_blank'
                rel='noreferrer'
                className='inline-flex min-w-0 items-center gap-1 truncate text-sm underline-offset-4 hover:underline'
              >
                <span className='truncate'>{siteUrl(sitesUrl, address)}</span>
                <ExternalLink className='size-3.5 shrink-0' />
              </a>
            ) : (
              <span className='truncate text-sm text-muted-foreground'>
                {siteUrl(sitesUrl, address)}
              </span>
            )}
          </div>
          {liveReleaseId && (
            <p className='text-sm text-muted-foreground'>
              {changed
                ? 'Saved changes are not published yet.'
                : 'The live site matches your saved pages.'}
            </p>
          )}
          <div className='flex gap-2'>
            <Button
              size='sm'
              disabled={pending}
              className='cursor-pointer'
              onClick={() => publish.mutate({})}
            >
              {publish.isPending && <Spinner />}
              {liveReleaseId ? 'Publish changes' : 'Publish'}
            </Button>
            {liveReleaseId && (
              <Button
                size='sm'
                variant='outline'
                disabled={pending}
                className='cursor-pointer'
                onClick={() => unpublish.mutate()}
              >
                {unpublish.isPending && <Spinner />}
                Unpublish
              </Button>
            )}
          </div>
        </section>
      ) : (
        <form
          className='space-y-3'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name='siteSlug'>
            {(field) => (
              <Field className='gap-1'>
                <FieldLabel htmlFor='site-address'>Site address</FieldLabel>
                <Input
                  id='site-address'
                  disabled={pending}
                  autoFocus
                  value={field.state.value}
                  maxLength={63}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
                <FieldDescription className='truncate'>
                  {siteUrl(sitesUrl, field.state.value || 'your-site')}
                </FieldDescription>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
          <Button
            size='sm'
            type='submit'
            disabled={pending}
            className='cursor-pointer'
          >
            {publish.isPending && <Spinner />}
            Publish
          </Button>
        </form>
      )}
      {error && (
        <p role='alert' className='text-sm text-destructive'>
          {error.message}
        </p>
      )}
      <p className='text-xs text-muted-foreground'>
        Only saved pages are published. Unsaved edits stay in Studio.
      </p>
      {releases.data.releases.length > 0 && (
        <section aria-labelledby='releases-heading' className='space-y-2'>
          <h3 id='releases-heading' className='text-sm font-medium'>
            Releases
          </h3>
          <ol className='divide-y rounded-md border text-sm'>
            {releases.data.releases.map((release) => (
              <li
                key={release.id}
                className='flex items-center gap-2 px-3 py-2'
              >
                <span className='font-medium'>#{release.number}</span>
                <span className='min-w-0 flex-1 truncate text-muted-foreground'>
                  {release.actorName} ·{' '}
                  {release.pageCount === 1
                    ? '1 page'
                    : `${release.pageCount} pages`}{' '}
                  · {new Date(release.createdAt).toLocaleString()}
                </span>
                {release.id === liveReleaseId && (
                  <Badge variant='outline'>Live</Badge>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
