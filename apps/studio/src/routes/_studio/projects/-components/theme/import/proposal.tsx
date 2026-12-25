import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { ThemeProposal as Proposal } from '@texivora/theme-import/proposal';
import { Button } from '@texivora/ui/components/button';
import { FieldError } from '@texivora/ui/components/field';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { Spinner } from '@texivora/ui/components/spinner';
import { useEffect, useEffectEvent } from 'react';
import { readThemeProposal } from '../../../../../../server/functions';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Reads what an agent proposed, which takes the place of choosing a source. */
export function ThemeProposal({
  id,
  onBack,
  onRead,
}: {
  id: string;
  /** Goes back to waiting for the agent, when that is where this came from. */
  onBack: (() => void) | undefined;
  /** Takes what was proposed, and the name of the agent. */
  onRead: (proposal: Proposal, agent: string) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const { data, error } = useQuery({
    queryKey: ['theme-proposal', projectId, id],
    queryFn: () => readThemeProposal({ data: { projectId, id } }),
    // It depends on the saved theme, so an earlier answer says nothing.
    gcTime: 0,
    // A proposal that is gone or outdated does not come back.
    retry: false,
  });
  const read = useEffectEvent(onRead);

  useEffect(() => {
    if (data) {
      read(data, data.agent);
    }
  }, [data]);

  return (
    <>
      <ResponsiveDialogBody className='pb-1'>
        {error ? (
          <FieldError errors={[error]} />
        ) : (
          <p
            role='status'
            className='flex items-center gap-2 text-sm text-muted-foreground'
          >
            <Spinner /> Loading the proposal
          </p>
        )}
      </ResponsiveDialogBody>
      {error && onBack && (
        <ResponsiveDialogFooter>
          <Button
            type='button'
            variant='outline'
            className='cursor-pointer'
            onClick={onBack}
          >
            Back
          </Button>
        </ResponsiveDialogFooter>
      )}
    </>
  );
}
