import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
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
import { Switch } from '@texivora/ui/components/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { ExternalLink, Globe, Zap } from 'lucide-react';
import type { ComponentProps } from 'react';
import { z } from 'zod';
import {
  publishSite,
  setAutoPublish,
  unpublishSite,
} from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { pagesQueryOptions } from '../-utils/pages';
import {
  hasUnpublishedChanges,
  releasesKey,
  releasesQueryOptions,
  siteUrl,
} from '../-utils/releases';
import { themeQueryOptions } from '../-utils/theme';
import { SiteDomains } from './domains/site-domains';
import { LiveDot } from './live-dot';
import { ReleaseActions } from './release-actions';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const schema = z.object({ siteSlug, autoPublish: z.boolean() });
// Publishing again keeps the saved address, which may predate today's rules.
const republishSchema = z.object({
  siteSlug: z.string(),
  autoPublish: z.boolean(),
});

type PublishInput = { siteSlug?: string; autoPublish?: boolean };

/** Opens publishing, and shows when each save publishes the live site. */
export function PublishButton({ partId }: { partId: string }) {
  const { projectId } = projectRoute.useParams();
  const releases = useQuery(releasesQueryOptions(projectId, partId));
  const auto = !!releases.data?.liveReleaseId && releases.data.autoPublish;

  return (
    <Button size='sm' variant='outline' asChild>
      <Link
        to='.'
        search={(previous) => ({ ...previous, panel: 'publish' })}
        aria-label={auto ? 'Publish (auto publish is on)' : 'Publish'}
        // The auto publish icon has its own tooltip.
        {...(auto ? {} : { title: 'Publish' })}
        className='cursor-pointer'
      >
        <Globe className='size-4' />
        {/* Smaller headers keep only the icon. */}
        <span className='hidden @3xl/studio-header:inline'>Publish</span>
        {auto && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                data-testid='auto-publish-indicator'
                className='inline-flex'
              >
                <Zap className='size-3.5 fill-current text-amber-500' />
              </span>
            </TooltipTrigger>
            <TooltipContent>
              Auto publish is on: saving by hand publishes the site, unless
              autosaved changes are waiting for you to publish.
            </TooltipContent>
          </Tooltip>
        )}
      </Link>
    </Button>
  );
}

/** The auto publish switch with its label and description. */
function AutoPublishField({
  id = 'auto-publish',
  'aria-describedby': describedBy = 'auto-publish-description',
  ...props
}: ComponentProps<typeof Switch>) {
  return (
    <div className='flex items-center justify-between gap-4 rounded-md border p-3'>
      <div className='space-y-0.5'>
        <FieldLabel htmlFor={id}>Auto publish</FieldLabel>
        <p id={describedBy} className='text-xs text-muted-foreground'>
          Publish the site again each time a page or the theme is saved by hand,
          unless autosaved changes are waiting for you to publish.
        </p>
      </div>
      <Switch id={id} aria-describedby={describedBy} {...props} />
    </div>
  );
}

/** Publishes a site that is not live, choosing its address the first time. */
function PublishForm({
  projectName,
  address,
  sitesUrl,
  pending,
  onPublish,
}: {
  projectName: string;
  address: string | null;
  sitesUrl: string;
  pending: boolean;
  onPublish: (input: PublishInput) => Promise<unknown>;
}) {
  const form = useForm({
    defaultValues: {
      siteSlug: address ?? slugFromName(projectName),
      // On by default, so the live site keeps up with pages saved by hand.
      autoPublish: true,
    },
    validators: { onSubmit: address ? republishSchema : schema },
    onSubmit: async ({ value }) => {
      await onPublish(
        address ? { autoPublish: value.autoPublish } : value,
      ).catch(() => {});
    },
  });

  return (
    <form
      className='space-y-3'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      {!address && (
        <form.Field name='siteSlug'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor='site-address'>Site address</FieldLabel>
              <Input
                id='site-address'
                disabled={pending}
                autoFocus
                value={field.state.value}
                maxLength={52}
                onChange={(event) => field.handleChange(event.target.value)}
              />
              <FieldDescription className='truncate'>
                {siteUrl(sitesUrl, field.state.value || 'your-site')}
              </FieldDescription>
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
      )}
      <form.Field name='autoPublish'>
        {(field) => (
          <AutoPublishField
            checked={field.state.value}
            disabled={pending}
            onCheckedChange={field.handleChange}
          />
        )}
      </form.Field>
      <Button
        size='sm'
        type='submit'
        disabled={pending}
        className='cursor-pointer'
      >
        {pending && <Spinner />}
        Publish
      </Button>
    </form>
  );
}

/** Publishes a project's site from the pages of its Web app, `partId`. */
export function PublishDialog({
  project,
  partId,
  open,
}: {
  project: { id: string; name: string };
  partId: string;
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
      {/* A fixed height, so the dialog does not jump as releases load. */}
      <DialogContent className='flex h-[min(38rem,calc(100dvh-2rem))] flex-col'>
        <DialogHeader>
          <DialogTitle>Publish</DialogTitle>
          <DialogDescription>
            Publish the saved pages of this project as a website.
          </DialogDescription>
        </DialogHeader>
        <div className='-mx-1 min-h-0 flex-1 overflow-y-auto px-1'>
          {open && <PublishPanel project={project} partId={partId} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PublishPanel({
  project,
  partId,
}: {
  project: { id: string; name: string };
  partId: string;
}) {
  const queryClient = useQueryClient();
  const releases = useQuery(releasesQueryOptions(project.id, partId));
  // Fresh revisions, so a page saved a moment ago counts as a change.
  const pages = useQuery({
    ...pagesQueryOptions(project.id, partId),
    staleTime: 0,
  });
  // A saved theme is a change to publish too.
  const theme = useQuery({ ...themeQueryOptions(project.id), staleTime: 0 });

  async function refresh() {
    await queryClient.invalidateQueries({
      queryKey: releasesKey(project.id),
    });
  }

  const publish = useMutation({
    mutationFn: (input: PublishInput) =>
      publishSite({ data: { projectId: project.id, partId, ...input } }),
    onSuccess: async ({ release }) => {
      notify.success('Site published', `Release #${release.number} is live.`);
      await refresh();
    },
    onError: (cause) => notify.error('Publish failed', cause.message),
  });
  const unpublish = useMutation({
    mutationFn: () =>
      unpublishSite({ data: { projectId: project.id, partId } }),
    onSuccess: async () => {
      notify.success('Site unpublished');
      await refresh();
    },
    onError: (cause) => notify.error('Unpublish failed', cause.message),
  });
  const autoPublish = useMutation({
    mutationFn: (enabled: boolean) =>
      setAutoPublish({
        data: { projectId: project.id, partId, autoPublish: enabled },
      }),
    onSuccess: async ({ autoPublish: enabled }) => {
      notify.success(enabled ? 'Auto publish is on' : 'Auto publish is off');
      await refresh();
    },
    onError: (cause) =>
      notify.error('Auto publish could not be changed', cause.message),
  });

  if (releases.isPending || pages.isPending || theme.isPending) {
    return (
      <p className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Spinner /> Loading
      </p>
    );
  }

  if (releases.isError || pages.isError || theme.isError) {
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
            void theme.refetch();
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

  const { live } = releases.data;
  const address = releases.data.siteSlug;
  const pending =
    publish.isPending || unpublish.isPending || autoPublish.isPending;
  const changed =
    !live ||
    releases.data.variablesChanged ||
    hasUnpublishedChanges(
      { pages: pages.data, themeRevision: theme.data.revision },
      live,
    );

  return (
    <div className='min-w-0 space-y-4'>
      {address && (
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
        </section>
      )}
      {liveReleaseId ? (
        <div className='space-y-3'>
          <AutoPublishField
            checked={
              autoPublish.isPending
                ? autoPublish.variables
                : releases.data.autoPublish
            }
            disabled={pending}
            onCheckedChange={(enabled) => autoPublish.mutate(enabled)}
          />
          <div className='flex gap-2'>
            <Button
              size='sm'
              disabled={pending}
              className='cursor-pointer'
              onClick={() => publish.mutate({})}
            >
              {publish.isPending && <Spinner />}
              Publish changes
            </Button>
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
          </div>
        </div>
      ) : (
        <PublishForm
          projectName={project.name}
          address={address}
          sitesUrl={sitesUrl}
          pending={pending}
          onPublish={(input) => publish.mutateAsync(input)}
        />
      )}
      <p className='text-xs text-muted-foreground'>
        Only saved pages and the saved theme are published. Unsaved edits stay
        in Studio.
      </p>
      {address && <SiteDomains partId={partId} published={!!liveReleaseId} />}
      {releases.data.releases.length > 0 && (
        <section aria-labelledby='releases-heading' className='space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <h3 id='releases-heading' className='text-sm font-medium'>
              Recent releases
            </h3>
            <Button variant='link' size='sm' className='h-auto p-0' asChild>
              <Link
                to='/projects/$projectId/apps/$partId/releases'
                params={{ projectId: project.id, partId }}
              >
                View all {releases.data.total}
              </Link>
            </Button>
          </div>
          <ol className='divide-y rounded-md border text-sm'>
            {releases.data.releases.map((release) => (
              <li
                key={release.id}
                className='flex items-center gap-2 py-1 pr-1 pl-3'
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
                  <LiveDot>This release is live</LiveDot>
                )}
                <ReleaseActions
                  partId={partId}
                  release={release}
                  live={release.id === liveReleaseId}
                  published={!!liveReleaseId}
                  siteSlug={address}
                  sitesUrl={sitesUrl}
                />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
