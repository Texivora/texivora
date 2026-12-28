import { useMutationState, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import type { previewAppDraft } from '../../../../../server/functions';
import { useDraftUpdates, useLeftOut } from '../../-hooks/app-edits';
import {
  acceptAppDraftMutationOptions,
  appDraftQueryOptions,
} from '../../-utils/app-drafts';
import { assetUrl } from '../../-utils/asset-files';
import { SitePreview } from '../site-preview';
import {
  EditBar,
  EditGroup,
  EditItem,
  EditsLayout,
  EditsList,
} from './edits/layout';
import { DraftError } from './error';
import { DraftArea, DraftSite } from './layout';
import { DraftPreviewSkeleton } from './skeleton';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** The app as its site would be, with links that work. */
export function AppDraftPreview() {
  const { projectId, draftId } = draftRoute.useParams();
  const { page } = draftRoute.useSearch();
  const draft = useQuery(appDraftQueryOptions(projectId, draftId));
  useDraftUpdates(draftId, draft);
  const { mutationKey } = acceptAppDraftMutationOptions(draftId);
  const notAdded = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state }) => state.error,
  }).at(-1);

  if (draft.isPending) {
    return <DraftPreviewSkeleton />;
  }

  if (draft.isError) {
    return <DraftError draft={draft} />;
  }

  const { name, files, pages } = draft.data;
  const preview = (
    <SitePreview
      title={`${name} preview`}
      files={files}
      page={page}
      // Named after the image, which the draft shows from the library.
      imageSrc={(file) => assetUrl(projectId, file.replace(/\.[a-z]+$/, ''))}
    />
  );

  return (
    <DraftArea>
      {/* Not a notification, which would cover the button to try again. */}
      {notAdded && (
        <p role='alert' className='text-sm text-destructive'>
          {notAdded.message}
        </p>
      )}
      {pages.length > 1 ? (
        <EditsLayout>
          <AppPages pages={pages} />
          <DraftSite className='max-md:h-[70dvh] max-md:shrink-0'>
            {preview}
          </DraftSite>
        </EditsLayout>
      ) : (
        <DraftSite>{preview}</DraftSite>
      )}
    </DraftArea>
  );
}

type AppPage = Awaited<ReturnType<typeof previewAppDraft>>['pages'][number];

/** The pages of the new app, to look at each and leave some out. */
function AppPages({ pages }: { pages: AppPage[] }) {
  const { page: shown = pages.find(({ isHome }) => isHome)?.file } =
    draftRoute.useSearch();
  const { without, choose } = useLeftOut();
  const navigate = useNavigate();

  return (
    <EditsList>
      <EditGroup
        title='Pages'
        description='Pages you leave out stay in this draft.'
      >
        {pages.map(({ id, name, file, isHome }) => (
          <EditItem
            key={id}
            aria-current={file && file === shown ? 'page' : undefined}
          >
            <EditBar>
              <Checkbox
                aria-label={`Add ${name}`}
                checked={isHome || !without.includes(id)}
                disabled={isHome}
                onCheckedChange={(checked) => choose(id, checked === true)}
              />
              <Button
                type='button'
                variant='link'
                className='h-auto min-w-0 flex-1 justify-start p-0 text-foreground'
                disabled={!file}
                onClick={() =>
                  void navigate({
                    to: '.',
                    replace: true,
                    search: (previous) => ({ ...previous, page: file }),
                  })
                }
              >
                <span className='truncate'>{name}</span>
              </Button>
              {isHome && <Badge variant='secondary'>Home page</Badge>}
            </EditBar>
            {!file && (
              <p className='text-xs text-muted-foreground'>
                It is made for each item of a collection, and none is published
                yet.
              </p>
            )}
          </EditItem>
        ))}
      </EditGroup>
    </EditsList>
  );
}
