import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate, useSearch } from '@tanstack/react-router';
import { FieldError } from '@texivora/ui/components/field';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useState } from 'react';
import { readThemeProposal } from '../../../../../../server/functions';
import { ThemeChanges } from './changes';
import { ThemeChangesSkeleton } from './skeleton';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Opens what an agent proposed for the theme, when the address names it. */
export function ThemeReview() {
  const proposal = useSearch({
    strict: false,
    select: (search) => search.proposal,
  });
  const navigate = useNavigate();

  function close() {
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous) => ({ ...previous, proposal: undefined }),
    });
  }

  return (
    <ResponsiveDialog
      open={proposal !== undefined}
      onOpenChange={(open) => !open && close()}
    >
      <ResponsiveDialogContent className={{ dialog: 'sm:max-w-3xl' }}>
        <ThemeReviewContent linked={proposal} onClose={close} />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function ThemeReviewContent({
  linked,
  onClose,
}: {
  linked: string | undefined;
  onClose: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  // Kept, because closing takes it out of the address while this still shows.
  const [id, setId] = useState(linked ?? '');

  if (linked && linked !== id) {
    setId(linked);
  }

  const { data, error } = useQuery({
    queryKey: ['theme-proposal', projectId, id],
    queryFn: () => readThemeProposal({ data: { projectId, id } }),
    enabled: id !== '',
    // It depends on the saved theme, so an earlier answer says nothing.
    gcTime: 0,
    // A proposal that is gone or outdated does not come back.
    retry: false,
  });

  function renderChanges() {
    if (error) {
      return (
        <ResponsiveDialogBody className='pb-1'>
          <FieldError errors={[error]} />
        </ResponsiveDialogBody>
      );
    }

    if (!data) {
      return <ThemeChangesSkeleton />;
    }

    return (
      <ThemeChanges
        key={id}
        proposal={data}
        draft={{
          id,
          projectId,
          change: 'theme',
          name: null,
          agent: data.agent,
        }}
        onClose={onClose}
      />
    );
  }

  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>Review theme changes</ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {data ? data.agent : 'Your agent'} proposed these. Take all of them,
          or only the ones you want.
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      {renderChanges()}
    </>
  );
}
