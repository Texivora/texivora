import { useForm } from '@tanstack/react-form';
import { useDebouncedValue } from '@tanstack/react-pacer';
import {
  useMutation,
  useQuery,
  useSuspenseQueries,
} from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useStore } from '@tanstack/react-store';
import {
  type ContentChange,
  missingWords,
  type PageContent,
  RevisionConflictError,
} from '@texivora/kernel';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { FileText, TriangleAlert } from 'lucide-react';
import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { useUnsavedForm } from '../../routes/_studio/-hooks/unsaved-form';
import { notify } from '../../routes/_studio/-utils/notify';
import {
  EditBar,
  EditPreview,
} from '../../routes/_studio/projects/-components/drafts/edits/layout';
import {
  DraftArea,
  DraftSite,
} from '../../routes/_studio/projects/-components/drafts/layout';
import { StudioScreenBoundary } from '../../routes/_studio/projects/-components/plugin-screen-boundary';
import { SitePreview } from '../../routes/_studio/projects/-components/site-preview';
import {
  useOpenProject,
  useProjectPermission,
} from '../../routes/_studio/projects/-hooks/project-access';
import {
  assetUrl,
  projectFileUrl,
} from '../../routes/_studio/projects/-utils/asset-files';
import { pagesQueryOptions } from '../../routes/_studio/projects/-utils/pages';
import { openApps } from '../../routes/_studio/projects/-utils/parts';
import { tellPublished } from '../../routes/_studio/projects/-utils/releases';
import { PaneEmpty } from '../../routes/_studio/projects/$projectId/-layout';
import {
  type ContentValues,
  changesOf,
  contentPreviewQueryOptions,
  type LostContent,
  lostContents,
  type OpenedContents,
  type PagePlace,
  pageContentsQueryOptions,
  saveContentsMutationOptions,
  sectionsOf,
  valuesOf,
  type Written,
  withChanges,
} from './contents';
import { ContentField } from './field';
import {
  ContentFields,
  ContentFieldsSkeleton,
  ContentForm,
  ContentGroup,
  ContentLayout,
  ContentPreviewSkeleton,
} from './layout';

const conflictMessage = new RevisionConflictError(undefined).message;

type Draft = {
  /** What was there to change when they left. */
  contents: readonly PageContent[];
  changes: ContentChange[];
  /** What had no place on the page any more by then. */
  lost: LostContent[];
};

/** What someone wrote on a page and did not save, for when they are back. */
const drafts = new Map<string, Draft>();

/** The pages of each app, and the one in the address or else the first. */
function useContentPages() {
  const { projectId = '', partId, pageId } = useParams({ strict: false });
  const apps = openApps(useOpenProject()?.parts ?? []);
  const lists = useSuspenseQueries({
    queries: apps.map(({ id }) => pagesQueryOptions(projectId, id)),
  });
  const groups = apps.map(({ id, name }, index) => ({
    id,
    name,
    pages: (lists[index]?.data ?? []).map((page) => ({
      value: page.id,
      name: page.name,
      place: { projectId, partId: id, pageId: page.id },
    })),
  }));
  const pages = groups.flatMap((group) => group.pages);

  return {
    groups: groups.filter((group) => group.pages.length > 0),
    current: pageId
      ? pages.find(
          ({ place }) => place.pageId === pageId && place.partId === partId,
        )
      : pages[0],
  };
}

function PageSelect() {
  const { groups, current } = useContentPages();
  const navigate = useNavigate();

  function open(pageId: string) {
    const place = groups
      .flatMap(({ pages }) => pages)
      .find(({ value }) => value === pageId)?.place;

    if (place) {
      void navigate({
        to: '/projects/$projectId/content/$partId/$pageId',
        params: place,
        search: true,
      });
    }
  }

  return (
    <Select value={current?.value ?? ''} onValueChange={open}>
      <SelectTrigger aria-label='Page' className='min-w-0 flex-1'>
        <SelectValue placeholder='Choose a page' />
      </SelectTrigger>
      <SelectContent>
        {groups.map(({ id, name, pages }) => (
          <SelectGroup key={id}>
            {groups.length > 1 && <SelectLabel>{name}</SelectLabel>}
            {pages.map((page) => (
              <SelectItem key={page.value} value={page.value}>
                {page.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

function problemOf(
  content: PageContent,
  written: Written | undefined,
): string | undefined {
  return content.kind === 'text' && written?.kind === 'text'
    ? missingWords(content, written.words)
    : undefined;
}

function hasProblem(contents: readonly PageContent[], values: ContentValues) {
  return contents.some((content, index) =>
    problemOf(content, values.contents[index]),
  );
}

/** The form of a page, which goes on when somebody else changes the page. */
function useContentForm(place: PagePlace, opened: OpenedContents) {
  const { pageId } = place;
  const canPublish = useProjectPermission('workspace.publishSite');
  const [base, setBase] = useState(opened);
  // What was just saved, until the page comes back with it.
  const sent = useRef<ContentValues>(undefined);
  const save = useMutation({
    ...saveContentsMutationOptions(place),
    onSuccess: (_saved, { changes }) => {
      sent.current = withChanges(valuesOf(base), changes);
    },
  });
  // What is saved, for when the screen goes away.
  const saved = useRef(opened);
  const [lost, setLost] = useState<LostContent[]>([]);
  const lostNow = useRef(lost);
  const form = useForm({
    defaultValues: valuesOf(base),
    onSubmit: async ({ value }) => {
      const { autoPublish } = await save.mutateAsync({
        expectedRevision: base.revision,
        changes: changesOf(valuesOf(base), value),
      });

      if (autoPublish) {
        tellPublished('Saved', [autoPublish]);
      } else {
        notify.success(
          'Saved',
          canPublish
            ? 'Publish the site to show it to visitors.'
            : 'Visitors see it once the site is published.',
        );
      }
    },
  });
  useUnsavedForm(form);

  // What someone wrote stays when the page is new, also after their own save.
  useEffect(() => {
    if (opened === base) {
      return;
    }

    const changes = changesOf(
      sent.current ?? valuesOf(base),
      form.state.values,
    );
    sent.current = undefined;
    const next = valuesOf(opened);
    setBase(opened);
    saved.current = opened;
    form.reset(next);

    if (changes.length > 0) {
      form.setFieldValue('contents', withChanges(next, changes).contents);
      const more = lostContents(base.contents, next, changes);
      setLost((previous) => [...previous, ...more]);
    }
  }, [opened, base, form]);

  useEffect(() => {
    lostNow.current = lost;
  }, [lost]);

  useEffect(() => {
    const draft = drafts.get(pageId);

    if (draft) {
      drafts.delete(pageId);
      const values = valuesOf(saved.current);
      form.setFieldValue(
        'contents',
        withChanges(values, draft.changes).contents,
      );
      setLost([
        ...draft.lost,
        ...lostContents(draft.contents, values, draft.changes),
      ]);
    }

    return () => {
      const { contents } = saved.current;
      const changes = changesOf(
        sent.current ?? valuesOf(saved.current),
        form.state.values,
      );

      if (changes.length > 0 || lostNow.current.length > 0) {
        drafts.set(pageId, { contents, changes, lost: lostNow.current });
      }
    };
  }, [form, pageId]);

  return { base, form, lost, clearLost: () => setLost([]), save };
}

/** What someone wrote where the page has something else now, to copy it. */
function LostContents({
  projectId,
  contents,
  onClose,
}: {
  projectId: string;
  contents: LostContent[];
  onClose: () => void;
}) {
  return (
    contents.length > 0 && (
      <Alert variant='warning'>
        <TriangleAlert />
        <AlertTitle>The page changed where you wrote</AlertTitle>
        <AlertDescription>
          <dl>
            {contents.map(({ id, label, written, assetId }, index) => (
              <Fragment key={`${id}-${index}`}>
                <dt className='font-medium'>{label}</dt>
                <dd className='break-words whitespace-pre-wrap'>
                  {assetId && (
                    <img
                      src={assetUrl(projectId, assetId)}
                      alt=''
                      className='size-16 rounded-md border object-cover'
                    />
                  )}
                  {written}
                </dd>
              </Fragment>
            ))}
          </dl>
          <Button type='button' size='sm' variant='outline' onClick={onClose}>
            Discard
          </Button>
        </AlertDescription>
      </Alert>
    )
  );
}

function OpenedPage({
  place,
  opened,
}: {
  place: PagePlace;
  opened: OpenedContents;
}) {
  const { base, form, lost, clearLost, save } = useContentForm(place, opened);
  const { contents } = base;
  const values = useStore(form.store, (state) => state.values);

  return (
    <>
      <ContentForm
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit().catch(() => undefined);
        }}
      >
        <EditBar>
          <PageSelect />
          <form.Subscribe
            selector={(state) =>
              [state.isSubmitting, state.isDefaultValue] as const
            }
          >
            {([isSaving, isSaved]) => (
              <Button
                type='submit'
                disabled={isSaving || isSaved || hasProblem(contents, values)}
              >
                {isSaving ? 'Saving…' : 'Save'}
              </Button>
            )}
          </form.Subscribe>
        </EditBar>
        {save.isError && (
          <Alert variant='destructive'>
            <AlertDescription>
              {save.error.message === conflictMessage
                ? 'Somebody else changed this page. Look at it, then save yours again.'
                : `${save.error.message} What you wrote is still here.`}
            </AlertDescription>
          </Alert>
        )}
        <LostContents
          projectId={place.projectId}
          contents={lost}
          onClose={clearLost}
        />
        {contents.length === 0 ? (
          <p className='text-sm text-muted-foreground'>
            This page has no words or images that you can change here.
          </p>
        ) : (
          <ContentFields>
            {sectionsOf(contents).map(({ id, name, items }) => (
              <ContentGroup key={items[0]?.content.id ?? id} title={name}>
                {items.map(({ content, index }) => (
                  <form.Field key={content.id} name={`contents[${index}]`}>
                    {({ state: { value }, handleChange }) =>
                      value && (
                        <ContentField
                          projectId={place.projectId}
                          content={content}
                          written={value}
                          error={problemOf(content, value)}
                          onChange={handleChange}
                        />
                      )
                    }
                  </form.Field>
                ))}
              </ContentGroup>
            ))}
          </ContentFields>
        )}
      </ContentForm>
      <ContentPreview place={place} opened={base} values={values} />
    </>
  );
}

/** The page as visitors would see it with what is in the form. */
function ContentPreview({
  place,
  opened,
  values,
}: {
  place: PagePlace;
  opened: OpenedContents;
  values: ContentValues;
}) {
  const [settled] = useDebouncedValue(values, { wait: 400 });
  const site = useQuery({
    ...contentPreviewQueryOptions(
      place,
      opened.revision,
      changesOf(valuesOf(opened), settled),
    ),
    // It waits while something is missing that the page needs.
    enabled: !hasProblem(opened.contents, settled),
  });

  if (site.isPending && !site.isError) {
    return <ContentPreviewSkeleton />;
  }

  return (
    <EditPreview>
      {site.isError && (
        <Alert variant='destructive'>
          <AlertDescription>
            The page can’t be shown right now. You can still save.
            <Button variant='link' onClick={() => void site.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {site.data && (
        <DraftSite>
          <SitePreview
            title={`Preview of ${opened.name}`}
            files={site.data.files}
            page={site.data.file}
            fileSrc={(name) => projectFileUrl(place.projectId, name)}
          />
        </DraftSite>
      )}
    </EditPreview>
  );
}

/** Keeps the choice of a page there, whatever becomes of the page itself. */
function PageFrame({ children }: { children: ReactNode }) {
  return (
    <div className='flex min-h-0 flex-col gap-4 max-md:shrink-0'>
      <EditBar>
        <PageSelect />
        <Button disabled>Save</Button>
      </EditBar>
      {children}
    </div>
  );
}

function OpenPage({ place }: { place: PagePlace }) {
  const opened = useQuery(pageContentsQueryOptions(place));

  if (opened.data) {
    return <OpenedPage place={place} opened={opened.data} />;
  }

  return (
    <>
      <PageFrame>
        {opened.isError ? (
          <Alert variant='destructive'>
            <TriangleAlert />
            <AlertDescription>
              {opened.error.message}
              <Button variant='link' onClick={() => void opened.refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <ContentFieldsSkeleton />
        )}
      </PageFrame>
      {!opened.isError && <ContentPreviewSkeleton />}
    </>
  );
}

function Content() {
  const { groups, current } = useContentPages();

  if (!current && groups.length > 0) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title='This page isn’t here'
        description='It was deleted, or you can’t see it any more.'
      >
        <PageSelect />
      </PaneEmpty>
    );
  }

  if (!current) {
    return (
      <PaneEmpty
        icon={<FileText />}
        title='No pages yet'
        description='What the pages of this project say and show is changed here.'
      />
    );
  }

  return (
    <DraftArea>
      <ContentLayout>
        <OpenPage key={current.value} place={current.place} />
      </ContentLayout>
    </DraftArea>
  );
}

export default function ContentScreen() {
  return (
    <StudioScreenBoundary subject='content'>
      <Content />
    </StudioScreenBoundary>
  );
}
