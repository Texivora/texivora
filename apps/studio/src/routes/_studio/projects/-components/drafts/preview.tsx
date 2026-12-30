import { useMutationState, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import type { previewAppDraft } from '../../../../../server/functions';
import { useDraftUpdates, useLeftOut } from '../../-hooks/app-edits';
import {
  acceptAppDraftMutationOptions,
  appDraftQueryOptions,
  leaveOutHint,
  leftPages,
} from '../../-utils/app-drafts';
import { projectFileUrl } from '../../-utils/asset-files';
import { SitePreview } from '../site-preview';
import { AddedWithEdits } from './edits/added';
import { PluginActs } from './edits/changes';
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

  const { name, files, pages, added, actions, redirects } = draft.data;
  const preview = (
    <SitePreview
      title={`${name} preview`}
      files={files}
      page={page}
      // A draft has no copies of its own.
      fileSrc={(file) => projectFileUrl(projectId, file)}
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
      <EditsLayout>
        <AppPages
          pages={pages}
          added={added}
          actions={actions}
          redirects={redirects}
        />
        <DraftSite className='max-md:h-[70dvh] max-md:shrink-0'>
          {preview}
        </DraftSite>
      </EditsLayout>
    </DraftArea>
  );
}

type AppDraft = Awaited<ReturnType<typeof previewAppDraft>>;
type AppPage = AppDraft['pages'][number];

/**
 * The pages of the new app, to look at each and leave some out, and what else
 * comes with it.
 */
function AppPages({
  pages,
  added,
  actions,
  redirects,
}: Pick<AppDraft, 'pages' | 'added' | 'actions' | 'redirects'>) {
  const { page: shown = pages.find(({ isHome }) => isHome)?.files[0]?.file } =
    draftRoute.useSearch();
  const { without, choose } = useLeftOut();

  return (
    <EditsList>
      <EditGroup title='Pages' description={leaveOutHint(pages)}>
        {pages.map(({ id, name, files, isHome }) => (
          <EditItem
            key={id}
            aria-current={
              files.some(({ file }) => file === shown) ? 'page' : undefined
            }
          >
            <EditBar>
              <Checkbox
                aria-label={`Add ${name}`}
                checked={isHome || !without.includes(id)}
                disabled={isHome}
                onCheckedChange={(checked) => choose(id, checked === true)}
              />
              {files[0] ? (
                <Button
                  variant='link'
                  className='h-auto min-w-0 flex-1 justify-start p-0 text-foreground'
                  asChild
                >
                  <Link
                    to='.'
                    search={(previous) => ({
                      ...previous,
                      page: files[0]?.file,
                    })}
                  >
                    <span className='truncate'>{name}</span>
                  </Link>
                </Button>
              ) : (
                <span className='min-w-0 flex-1 truncate text-muted-foreground'>
                  {name}
                </span>
              )}
              {isHome && <Badge variant='secondary'>Home page</Badge>}
            </EditBar>
            {files.length > 1 && files.some(({ file }) => file === shown) && (
              <ItemPicker name={name} files={files} shown={shown} />
            )}
            {files.length === 0 && (
              <p className='text-xs text-muted-foreground'>
                It is made for each item of a collection, and none is published
                yet.
              </p>
            )}
          </EditItem>
        ))}
      </EditGroup>
      <PluginActs acts={actions} />
      <AddedWithEdits
        title='Also added to the project'
        added={added}
        redirects={redirects}
        redirectsWait={leftPages(pages, without).length > 0}
      />
    </EditsList>
  );
}

/** Chooses the item that a page made for each of them is shown for. */
function ItemPicker({
  name,
  files,
  shown,
}: Pick<AppPage, 'name' | 'files'> & { shown: string | undefined }) {
  const navigate = useNavigate();

  return (
    <Select
      {...(shown !== undefined && { value: shown })}
      onValueChange={(page) =>
        void navigate({
          to: '.',
          search: (previous) => ({ ...previous, page }),
        })
      }
    >
      <SelectTrigger
        aria-label={`Item shown on ${name}`}
        size='sm'
        className='w-full'
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {files.map((item) => (
          <SelectItem key={item.file} value={item.file}>
            {item.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
