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
import { AgentPrompt, AgentSetup } from '../../../../-components/agent-setup';
import { useOpenProject } from '../../../-hooks/project-access';
import { themePrompt } from './agent-prompt';
import { themeImport } from './form';
import { ThemeWish } from './wish';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const { useMultiStepFormData } = themeImport.context;

/**
 * What someone wants from their agent, and the prompt that asks for it, shown
 * until the theme it proposes is here.
 */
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
  const project = useOpenProject();
  const wish = useMultiStepFormData(
    ({ stepSchema }) => stepSchema.value.step1.fields.wish.defaultValue,
  );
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
        <ThemeWish />
        {ask && (
          <>
            <p className='text-sm text-muted-foreground'>
              Paste the prompt into Claude, Claude Code or Codex. If it should
              go by your code, do that in the code’s folder. Keep this open, and
              the theme shows up here to review.
            </p>
            <AgentPrompt
              prompt={themePrompt({
                wish,
                // Someone else chose the name of a project you were invited to.
                projectName:
                  project?.role === 'owner' ? project.name : undefined,
                address: ask.address,
                connect: ask.connect,
              })}
            />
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
                  <AgentSetup key={setup.name} {...setup} />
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
