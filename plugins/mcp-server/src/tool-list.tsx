import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { useAllowed } from '@texivora/plugin-sdk-react';
import {
  SettingsGroup,
  SettingsHeader,
  SettingsItem,
  SettingsList,
  SettingsSection,
} from '@texivora/settings-ui-plugin';
import type { ScreenProps } from '@texivora/tabs-plugin';
import { ScreenActions } from '@texivora/tabs-plugin/react';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { CopyButton } from '@texivora/ui/components/copy-button';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Switch } from '@texivora/ui/components/switch';
import { Plus, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { mcpServer, type SavedTool } from './index';
import { reasonOf, useSetOn, useToolParts, useTools } from './use-tools';
import { WaitingCalls } from './waiting-calls';

/** Where agents connect, and the tools below, also while those load. */
function ToolsArea({
  waiting,
  address,
  children,
}: {
  /** What waits for someone, above everything else. */
  waiting?: ReactNode;
  address: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className='min-h-0 flex-1 overflow-y-auto p-4 pb-24'>
      <div className='mx-auto max-w-3xl space-y-6'>
        {waiting}
        <SettingsSection title='Connect'>
          <SettingsHeader title='Connect' />
          <SettingsGroup>
            <ActionRow isStacked>
              <ActionRowTitle>Address</ActionRowTitle>
              <ActionRowDescription>
                Add it to your agent as a remote MCP server. Everyone signs in
                as themselves, and their agent can do what they can.
              </ActionRowDescription>
              <ActionRowAction>{address}</ActionRowAction>
            </ActionRow>
          </SettingsGroup>
        </SettingsSection>
        <SettingsSection title='Tools'>
          <SettingsHeader title='Tools' />
          {children}
        </SettingsSection>
      </div>
    </div>
  );
}

function RowsLoading() {
  return (
    <SettingsList>
      {['first', 'second'].map((row) => (
        <SettingsItem key={row}>
          <ActionRow>
            <ActionRowTitle>
              <Skeleton className='my-0.5 h-4 w-40' />
            </ActionRowTitle>
            <ActionRowDescription>
              <Skeleton className='my-0.5 h-3 w-64 max-w-full' />
            </ActionRowDescription>
          </ActionRow>
        </SettingsItem>
      ))}
    </SettingsList>
  );
}

const addressLoading = <Skeleton className='my-1.5 h-5 w-full max-w-md' />;

export function ToolsLoadingActions() {
  const canSave = useAllowed(mcpServer, 'save');

  return canSave ? (
    <Button size='sm' disabled>
      <Plus /> New tool
    </Button>
  ) : null;
}

export function ToolsLoading() {
  return (
    <ToolsArea address={addressLoading}>
      <RowsLoading />
    </ToolsArea>
  );
}

function Address({ projectId }: { projectId: string }) {
  const { data, isError, error } = useToolParts(projectId);

  if (isError) {
    return (
      <p role='alert' className='text-xs text-destructive'>
        {reasonOf(error)}
      </p>
    );
  }

  return data ? (
    <div className='flex w-full min-w-0 items-center gap-1'>
      <code className='min-w-0 flex-1 text-xs break-all'>{data.address}</code>
      <CopyButton value={data.address} aria-label='Copy address' />
    </div>
  ) : (
    addressLoading
  );
}

function ToolRow({
  projectId,
  tool: { id, title, description, isOn },
  href,
}: {
  projectId: string;
  tool: SavedTool;
  /** Where it opens, for someone who can change it. */
  href: string | undefined;
}) {
  const canTurn = useAllowed(mcpServer, 'setOn');
  const setOn = useSetOn(projectId);

  return (
    <SettingsItem>
      <ActionRow>
        <ActionRowTitle>
          {href ? (
            <a
              href={href}
              className='underline-offset-4 outline-none hover:underline focus-visible:underline'
            >
              {title}
            </a>
          ) : (
            title
          )}
        </ActionRowTitle>
        <ActionRowDescription>{description}</ActionRowDescription>
        {canTurn && (
          <ActionRowAction
            problem={setOn.isError ? reasonOf(setOn.error) : undefined}
          >
            <Switch
              aria-label={`Agents can use ${title}`}
              checked={setOn.isPending ? setOn.variables.isOn : isOn}
              onCheckedChange={(next) => setOn.mutate({ id, isOn: next })}
            />
          </ActionRowAction>
        )}
      </ActionRow>
    </SettingsItem>
  );
}

/** Where agents connect, and every tool that they can get there. */
export function ToolList({
  projectId,
  addressOf,
}: Pick<ScreenProps, 'projectId' | 'addressOf'>) {
  const tools = useTools(projectId);
  const canSave = useAllowed(mcpServer, 'save');

  return (
    <ToolsArea
      waiting={!tools.isPending && <WaitingCalls projectId={projectId} />}
      address={
        tools.isPending ? addressLoading : <Address projectId={projectId} />
      }
    >
      {canSave && (
        <ScreenActions>
          <Button size='sm' asChild>
            <a href={addressOf('new')}>
              <Plus /> New tool
            </a>
          </Button>
        </ScreenActions>
      )}
      {tools.isPending && <RowsLoading />}
      {tools.isError && (
        <Alert variant='destructive'>
          <AlertDescription>{reasonOf(tools.error)}</AlertDescription>
        </Alert>
      )}
      {tools.data?.length === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Wrench />
            </EmptyMedia>
            <EmptyTitle>No tools yet</EmptyTitle>
            <EmptyDescription>
              A tool is something that agents can do here, such as replacing two
              files at once.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {tools.data && tools.data.length > 0 && (
        <SettingsList>
          {tools.data.map((tool) => (
            <ToolRow
              key={tool.id}
              projectId={projectId}
              tool={tool}
              href={canSave ? addressOf(tool.id) : undefined}
            />
          ))}
        </SettingsList>
      )}
    </ToolsArea>
  );
}
