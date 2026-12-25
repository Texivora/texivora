import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@texivora/ui/components/collapsible';
import { FieldError } from '@texivora/ui/components/field';
import {
  ResponsiveDialogBody,
  ResponsiveDialogFooter,
} from '@texivora/ui/components/responsive-dialog';
import { Spinner } from '@texivora/ui/components/spinner';
import { useEffect, useEffectEvent } from 'react';
import {
  askForTheme,
  getLatestThemeProposal,
} from '../../../../../../server/functions';
import { AgentCommand, AgentPrompt } from '../../../../-components/agent-setup';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** What to tell an agent, shown until the theme it proposes is here. */
export function ThemeAgentSource({
  answered,
  onBack,
  onPropose,
}: {
  /** The proposal that was opened before, when this waits for another one. */
  answered: string | undefined;
  onBack: () => void;
  /** Takes the ID of the proposal. */
  onPropose: (id: string) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const { data: ask, error: askError } = useQuery({
    queryKey: ['theme-prompt', projectId],
    queryFn: () => askForTheme({ data: { projectId } }),
    // It says which proposal was already here, so it is read only once each
    // time this opens.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
  });
  const { data: latest, error: latestError } = useQuery({
    queryKey: ['latest-theme-proposal', projectId],
    queryFn: () => getLatestThemeProposal({ data: { projectId } }),
    enabled: ask !== undefined,
    refetchInterval: 3000,
    gcTime: 0,
  });
  const error = askError ?? latestError;
  const propose = useEffectEvent(onPropose);

  useEffect(() => {
    if (ask && latest && latest !== (answered ?? ask.latest)) {
      propose(latest);
    }
  }, [answered, ask, latest]);

  return (
    <>
      <ResponsiveDialogBody className='space-y-4 pb-1'>
        <p className='text-sm text-muted-foreground'>
          Paste this into Claude Code or Codex, in the folder with your code.
          Keep this open, and the theme shows up here to review.
        </p>
        {ask && (
          <>
            <AgentPrompt prompt={ask.prompt} />
            <Collapsible className='space-y-3'>
              <CollapsibleTrigger asChild>
                <Button
                  type='button'
                  size='sm'
                  variant='link'
                  className='h-auto cursor-pointer p-0 text-xs text-muted-foreground'
                >
                  Rather connect your agent yourself?
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className='space-y-3'>
                {ask.setups.map((setup) => (
                  <AgentCommand key={setup.name} {...setup} />
                ))}
              </CollapsibleContent>
            </Collapsible>
          </>
        )}
      </ResponsiveDialogBody>
      <ResponsiveDialogFooter className='items-center sm:justify-between'>
        {error ? (
          <FieldError errors={[error]} />
        ) : (
          <p
            role='status'
            className='flex items-center gap-2 text-sm text-muted-foreground'
          >
            <Spinner /> Waiting for your agent
          </p>
        )}
        <Button
          type='button'
          variant='outline'
          className='cursor-pointer'
          onClick={onBack}
        >
          Back
        </Button>
      </ResponsiveDialogFooter>
    </>
  );
}
