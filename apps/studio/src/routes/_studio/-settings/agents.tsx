import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { CopyButton } from '@texivora/ui/components/copy-button';
import {
  SettingsGroup,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { disconnectAgent } from '../../../server/functions';
import { AgentsSettingsLayout } from './layout';
import { agentsQueryOptions } from './queries';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function AgentsSettings() {
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(agentsQueryOptions);
  const disconnect = useMutation({
    mutationFn: (id: string) => disconnectAgent({ data: { id } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: agentsQueryOptions.queryKey }),
  });

  return (
    <AgentsSettingsLayout>
      <SettingsSection aria-labelledby='connected-agents-title'>
        <SettingsTitle id='connected-agents-title'>Connected</SettingsTitle>
        <SettingsGroup>
          {data.connected.length === 0 ? (
            <p className='p-4 text-sm text-muted-foreground'>
              No agent is connected.
            </p>
          ) : null}
          {data.connected.map((agent) => (
            <div
              key={agent.id}
              className='flex items-center justify-between gap-4 p-4 text-sm'
            >
              <div className='min-w-0'>
                <p className='truncate font-medium'>{agent.name}</p>
                <p className='text-muted-foreground' suppressHydrationWarning>
                  Connected {dateFormat.format(agent.connectedAt)}
                </p>
              </div>
              <Button
                type='button'
                variant='outline'
                size='sm'
                aria-label={`Disconnect ${agent.name}`}
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate(agent.id)}
              >
                Disconnect
              </Button>
            </div>
          ))}
        </SettingsGroup>
        {disconnect.isError ? (
          <p role='alert' className='px-4 text-sm text-destructive'>
            Unable to disconnect the agent. Please try again.
          </p>
        ) : null}
      </SettingsSection>
      <SettingsSection aria-labelledby='tell-agent-title'>
        <SettingsTitle id='tell-agent-title'>
          Just tell your agent
        </SettingsTitle>
        <p className='px-4 text-sm text-muted-foreground'>
          Paste this into Claude Code or Codex. It sets itself up, and your
          browser then asks whether to allow it.
        </p>
        <SettingsGroup>
          <div className='space-y-2 p-4 text-sm'>
            <div className='flex items-center justify-between gap-4'>
              <p className='font-medium'>Prompt</p>
              <CopyButton value={data.prompt} aria-label='Copy the prompt' />
            </div>
            <p className='rounded-lg bg-muted p-3 text-xs break-words whitespace-pre-wrap'>
              {data.prompt}
            </p>
          </div>
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection aria-labelledby='connect-agent-title'>
        <SettingsTitle id='connect-agent-title'>
          Or connect it yourself
        </SettingsTitle>
        <p className='px-4 text-sm text-muted-foreground'>
          Run these in your terminal instead.
        </p>
        <SettingsGroup>
          {data.setups.map(({ name, command }) => (
            <div key={name} className='space-y-2 p-4 text-sm'>
              <div className='flex items-center justify-between gap-4'>
                <p className='font-medium'>{name}</p>
                <CopyButton
                  value={command}
                  aria-label={`Copy the commands for ${name}`}
                />
              </div>
              <pre className='overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs'>
                {command}
              </pre>
            </div>
          ))}
        </SettingsGroup>
      </SettingsSection>
    </AgentsSettingsLayout>
  );
}
