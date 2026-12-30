import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import { Label } from '@texivora/ui/components/label';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { type ComponentProps, type ReactNode, useState } from 'react';
import type { DraftNotification } from '../../../-utils/notifications';
import { useAcceptAppDraft, useAcceptEdits } from '../../-hooks/accept-draft';
import { useDraftUpdates, useNewDeletions } from '../../-hooks/app-edits';
import {
  addLabel,
  appDraftQueryOptions,
  leftPages,
} from '../../-utils/app-drafts';
import {
  type AppEdit,
  type AppEdits,
  acceptLabel,
  appEditsQueryOptions,
  editsOf,
  isRemoved,
  itemEffects,
} from '../../-utils/app-edits';
import { AddedWithEdits } from './edits/added';
import { PluginActs, PluginValues } from './edits/changes';
import { EditBadge, EditBar } from './edits/layout';

type AcceptProps = { draft: DraftNotification; onClose: () => void };

/**
 * Accepts a draft without opening it, once the person saw what is in it and
 * left out what they do not want yet. Only that is accepted: what the agent
 * changes meanwhile shows first.
 */
export function AcceptDraft({
  draft,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: Pick<AcceptProps, 'draft'> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & Pick<ComponentProps<typeof AlertDialogContent>, 'onCloseAutoFocus'>) {
  const Accept = draft.change === 'edits' ? AcceptEdits : AcceptApp;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <Accept draft={draft} onClose={() => onOpenChange(false)} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** What the person leaves out while the dialog is open. */
function useChoices() {
  const [without, setWithout] = useState<string[]>([]);

  return {
    without,
    leaveOut: (ids: string[]) =>
      setWithout((previous) => [...new Set([...previous, ...ids])]),
    choose: (id: string, isChosen: boolean) =>
      setWithout((previous) =>
        isChosen ? previous.filter((item) => item !== id) : [...previous, id],
      ),
  };
}

function AcceptApp({ draft, onClose }: AcceptProps) {
  const { id: draftId, projectId, name, agent } = draft;
  const app = useQuery(appDraftQueryOptions(projectId, draftId));
  useDraftUpdates(draftId, app);
  const accept = useAcceptAppDraft({
    projectId,
    draftId,
    onAccepted: onClose,
  });
  const { without, choose } = useChoices();
  const {
    version = '',
    pages = [],
    added,
    actions = [],
    redirects = 0,
  } = app.data ?? {};
  const left = leftPages(pages, without);

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Add {name} to the project?</AlertDialogTitle>
        <AlertDialogDescription>
          {agent} built this app. It is not published until you do that. Pages
          you leave out stay in the draft.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <DraftContents
        draft={app}
        error={accept.error}
        also={
          <>
            <PluginActs acts={actions} />
            <AddedWithEdits
              title='Also added to the project'
              added={added}
              redirects={redirects}
              redirectsWait={left.length > 0}
            />
          </>
        }
      >
        {pages.map((page) => (
          <DraftPart
            key={page.id}
            name={page.name}
            change='added'
            chosen={!left.includes(page.id)}
            // An app opens with its home page, so it always comes along.
            disabled={page.isHome}
            onChoose={(isChosen) => choose(page.id, isChosen)}
          />
        ))}
      </DraftContents>
      <AcceptFooter
        accepting={accept.isPending}
        disabled={!app.data || app.isFetching}
        onAccept={() =>
          accept.mutate({ data: { projectId, draftId, version, left } })
        }
      >
        {addLabel(pages.length - left.length, pages.length)}
      </AcceptFooter>
    </>
  );
}

function AcceptEdits({ draft, onClose }: AcceptProps) {
  const { id: draftId, projectId, name, agent } = draft;
  const review = useQuery(appEditsQueryOptions(projectId, draftId));
  useDraftUpdates(draftId, review);
  const { appId = '', version = '' } = review.data ?? {};
  const accept = useAcceptEdits({
    projectId,
    draftId,
    onAccepted: onClose,
    appId,
    name: name ?? undefined,
  });
  const { without, choose, leaveOut } = useChoices();
  useNewDeletions(draftId, review.data, leaveOut);
  const edits = review.data ? editsOf(review.data) : [];
  const chosen = edits.filter(({ id }) => !without.includes(id));

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Accept changes to {name}?</AlertDialogTitle>
        <AlertDialogDescription>
          {agent} made these. What you leave out stays in the draft.
          {review.data &&
            showsAtOnce(review.data, chosen) &&
            ' Published sites show the collections, items and redirects as soon as you accept them.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <DraftContents
        draft={review}
        error={accept.error}
        also={<AddedWithEdits added={review.data?.added} />}
      >
        {review.data &&
          edits.map((edit) => (
            <DraftPart
              key={edit.id}
              name={edit.name}
              change={changeOf(edit, review.data)}
              chosen={chosen.includes(edit)}
              onChoose={(isChosen) => choose(edit.id, isChosen)}
            >
              {'values' in edit && <PluginValues act={edit} />}
            </DraftPart>
          ))}
      </DraftContents>
      {review.data && needsLook(review.data, chosen) && (
        <p className='rounded-md bg-warning-muted p-2 text-xs'>
          Some of these replace what was saved since, or leave items without a
          value.{' '}
          <Link
            to='/projects/$projectId/drafts/$draftId'
            params={{ projectId, draftId }}
            search={without.length > 0 ? { without } : {}}
            onClick={onClose}
            className='underline'
          >
            See which
          </Link>
        </p>
      )}
      <AcceptFooter
        accepting={accept.isPending}
        disabled={
          !review.data ||
          review.isFetching ||
          (chosen.length === 0 && edits.length > 0)
        }
        onAccept={() =>
          accept.mutate({
            data: {
              projectId,
              draftId,
              version,
              ids: chosen.map(({ id }) => id),
            },
          })
        }
      >
        {acceptLabel(chosen.length, edits.length)}
      </AcceptFooter>
    </>
  );
}

/** What becomes of something in the project. */
function changeOf(edit: AppEdit, { pages, items }: AppEdits) {
  if (isRemoved(edit)) {
    return 'removed';
  }

  return [...pages, ...items].some(
    ({ id, before }) => id === edit.id && !before,
  )
    ? 'added'
    : 'changed';
}

/** Whether visitors see some of the chosen changes without publishing. */
function showsAtOnce(
  { collections, items, removed, redirects }: AppEdits,
  chosen: readonly AppEdit[],
) {
  const shown = [
    ...collections,
    ...items,
    ...(redirects ? [redirects] : []),
    ...removed.filter(({ kind }) => ['collection', 'item'].includes(kind)),
  ];

  return shown.some(({ id }) => chosen.some((edit) => edit.id === id));
}

/** Whether accepting loses something that the names alone do not say. */
function needsLook({ collections }: AppEdits, chosen: readonly AppEdit[]) {
  const ids = chosen.map(({ id }) => id);

  return (
    chosen.some(
      ({ before }) =>
        typeof before === 'object' &&
        'changedSince' in before &&
        before.changedSince,
    ) ||
    collections.some((collection) => {
      const { emptying, lacking } = itemEffects(collection, ids);

      return (
        ids.includes(collection.id) && emptying.length + lacking.length > 0
      );
    })
  );
}

/** What a draft has, or why it cannot be read or was not accepted. */
function DraftContents({
  draft: { isPending, error: unread },
  error,
  also,
  children,
}: {
  draft: Pick<UseQueryResult, 'isPending' | 'error'>;
  error: Error | null;
  /** What else comes with it. */
  also: ReactNode;
  children: ReactNode;
}) {
  const problem = unread ?? error;

  return (
    <div className='grid max-h-[50dvh] gap-4 overflow-y-auto text-sm'>
      {problem && (
        <p role='alert' className='text-destructive'>
          {problem.message}
        </p>
      )}
      <ul className='grid gap-2'>
        {isPending ? <DraftPartsSkeleton /> : children}
      </ul>
      {also}
    </div>
  );
}

function DraftPart({
  name,
  change,
  chosen,
  disabled,
  onChoose,
  children,
}: {
  name: string;
  /** Whether it is accepted too, for one that can be left out. */
  chosen?: boolean;
  disabled?: boolean;
  onChoose?: (chosen: boolean) => void;
  /** What there is to know before accepting it, under its name. */
  children?: ReactNode;
} & ComponentProps<typeof EditBadge>) {
  return (
    <li className='grid gap-2'>
      <EditBar>
        {onChoose ? (
          <Label className='min-w-0 flex-1 cursor-pointer font-normal'>
            <Checkbox
              checked={chosen}
              disabled={disabled}
              onCheckedChange={(checked) => onChoose(checked === true)}
            />
            <span className='truncate'>{name}</span>
          </Label>
        ) : (
          <span className='min-w-0 truncate'>{name}</span>
        )}
        <EditBadge change={change} />
      </EditBar>
      {children}
    </li>
  );
}

function DraftPartsSkeleton() {
  return ['w-24', 'w-32', 'w-20'].map((width) => (
    <li
      key={width}
      className='flex items-center justify-between gap-2'
      aria-hidden
    >
      <Skeleton className={`h-4 ${width}`} />
      <Skeleton className='h-5.5 w-16 rounded-full' />
    </li>
  ));
}

function AcceptFooter({
  accepting,
  disabled,
  onAccept,
  children,
}: {
  accepting: boolean;
  disabled: boolean;
  onAccept: () => void;
  children: ReactNode;
}) {
  return (
    <AlertDialogFooter>
      <AlertDialogCancel variant='ghost' disabled={accepting}>
        Cancel
      </AlertDialogCancel>
      <Button disabled={accepting || disabled} onClick={onAccept}>
        {accepting && <Spinner />}
        {children}
      </Button>
    </AlertDialogFooter>
  );
}
