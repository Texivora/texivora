import {
  DraftActions,
  DraftContent,
  DraftTitle,
} from '../../-components/drafts/draft';
import { DraftSkeleton } from '../../-components/drafts/skeleton';
import { defineResourceLayout, paneState } from '../../-components/pane-layout';
import { errorState, loadingStateOf } from '../-layout';

/** What an agent built or changed, to look through before it is accepted. */
const draftState = paneState.createRenderState({
  state: 'default',
  render: function DraftPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <DraftContent />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...draftState,
    ...loadingStateOf(DraftSkeleton),
    ...errorState,
  },
});

export const DraftsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'drafts',
  name: 'DraftsPane',
  title: <DraftTitle />,
  actions: <DraftActions />,
  subject: 'this draft',
});
