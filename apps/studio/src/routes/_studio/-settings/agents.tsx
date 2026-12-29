import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { defaultAgentAccess } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  SettingsGroup,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { disconnectAgent, setAgentAccess } from '../../../server/functions';
import { AgentIcon } from '../-components/agent-icon';
import { AgentPrompt, AgentSetup } from '../-components/agent-setup';
import { AgentAccessSetting } from './agent-access';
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
                <p className='flex items-center gap-2 font-medium'>
                  <AgentIcon agent={agent.name} />
                  <span className='truncate'>{agent.name}</span>
                </p>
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
      <SettingsSection aria-labelledby='agent-access-title'>
        <SettingsTitle id='agent-access-title'>Permission</SettingsTitle>
        <AgentAccessSetting
          id='agent-access'
          value={data.access}
          onSave={async (access) => {
            await setAgentAccess({
              data: { access: access ?? defaultAgentAccess },
            });
            await queryClient.invalidateQueries({
              queryKey: agentsQueryOptions.queryKey,
            });
          }}
        />
        <p className='px-4 text-sm text-muted-foreground'>
          A workspace or project can choose its own. An agent can’t change this.
        </p>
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
          <div className='p-4'>
            <AgentPrompt prompt={data.prompt} />
          </div>
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection aria-labelledby='connect-agent-title'>
        <SettingsTitle id='connect-agent-title'>
          Or connect it yourself
        </SettingsTitle>
        <SettingsGroup>
          {data.setups.map((setup) => (
            <div key={setup.name} className='p-4'>
              <AgentSetup {...setup} />
            </div>
          ))}
        </SettingsGroup>
      </SettingsSection>
    </AgentsSettingsLayout>
  );
}
