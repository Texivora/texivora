import { Skeleton } from '@texivora/ui/components/skeleton';
import { useListedDraft } from '../../-hooks/app-edits';
import { AppDraftActions } from './actions';
import { DraftActionsLoading } from './actions-loading';
import { EditsActions } from './edits/actions';
import { EditsReview } from './edits/review';
import { EditsTitle } from './edits/title';
import { AppDraftPreview } from './preview';
import { DraftPreviewSkeleton } from './skeleton';
import { AppDraftTitle } from './title';

/*
 * A draft is a new app, or changes to one the project has. The list of drafts
 * says which, and a draft that is not in it says itself why it is gone.
 */

export function DraftTitle() {
  const { data, isPending } = useListedDraft();

  if (isPending) {
    return <Skeleton className='h-4 w-40' />;
  }

  return data?.appId ? <EditsTitle /> : <AppDraftTitle />;
}

export function DraftActions() {
  const { data, isPending } = useListedDraft();

  if (isPending) {
    return <DraftActionsLoading />;
  }

  return data?.appId ? <EditsActions /> : <AppDraftActions />;
}

export function DraftContent() {
  const { data, isPending } = useListedDraft();

  if (isPending) {
    return <DraftPreviewSkeleton />;
  }

  return data?.appId ? <EditsReview /> : <AppDraftPreview />;
}
