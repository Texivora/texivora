import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { useListedDraft } from '../../-hooks/app-edits';
import { AppDraftActions } from './actions';
import { EditsActions } from './edits/actions';
import { EditsReview } from './edits/review';
import { EditsTitle } from './edits/title';
import { DraftArea } from './layout';
import { AppDraftPreview } from './preview';
import { AppDraftTitle } from './title';

/*
 * A draft is a new app, or changes to one the project has. The list of drafts
 * says which, and a draft that is not in it says itself why it is gone. The two
 * look different, so until the list is there nothing shows that only one has.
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
    return null;
  }

  return data?.appId ? <EditsActions /> : <AppDraftActions />;
}

export function DraftContent() {
  const { data, isPending } = useListedDraft();

  if (isPending) {
    return (
      <DraftArea
        role='status'
        aria-label='Loading the draft'
        className='grid place-items-center'
      >
        <Spinner />
      </DraftArea>
    );
  }

  return data?.appId ? <EditsReview /> : <AppDraftPreview />;
}
