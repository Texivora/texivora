import { DraftActions } from '../../-components/drafts/actions';
import { DraftPreview } from '../../-components/drafts/preview';
import { DraftSkeleton } from '../../-components/drafts/skeleton';
import { DraftTitle } from '../../-components/drafts/title';
import {
  defineResourceLayout,
  errorState,
  loadingStateOf,
  paneState,
} from '../-layout';

/** An app an agent built, to look through before it is added. */
const draftState = paneState.createRenderState({
  state: 'default',
  render: function DraftPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <DraftPreview />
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
