import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect, useHydrated } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { z } from 'zod';
import { authClient } from '../../lib/auth-client';
import { describeAgent, getSession } from '../../server/functions';
import { agentRequestExpired } from './-components/agent-request';
import { createAuthLayout } from './-layout';

const ConnectAgentLayout = createAuthLayout({
  resource: 'connectAgent',
  name: 'ConnectAgentLayout',
  title: 'Connect an agent?',
  description: 'It will work in Texivora for you, with your access.',
  footer: (
    <p className='text-center text-sm text-muted-foreground'>
      You can disconnect it at any time in Settings.
    </p>
  ),
});

/** The agent's request as the backend signed it. */
const agentRequestSchema = z.object({ request: z.string().catch('') });

export const Route = createFileRoute('/_auth/connect-agent')({
  validateSearch: agentRequestSchema,
  // No other site may show this page inside its own and have it clicked.
  headers: () => ({ 'content-security-policy': "frame-ancestors 'none'" }),
  beforeLoad: async () => {
    if (!(await getSession())) {
      throw redirect({ to: '/login', search: true });
    }
  },
  loaderDeps: ({ search }) => ({ request: search.request }),
  loader: ({ deps }) => {
    const request = new URLSearchParams(deps.request);

    return describeAgent({
      data: {
        id: request.get('client_id') ?? '',
        scope: request.get('scope') ?? '',
      },
    }).catch(() => null);
  },
  gcTime: 0,
  component: ConnectAgentPage,
});

const permissionLabels = {
  'projects:read': 'See your projects, with their themes, pages and content',
  'drafts:write':
    'Read the design of websites, add plugins to your projects, and draft new apps and changes to apps and themes. Your settings say when it can save a draft without your review',
  'tools:use':
    'Use the tools of your projects’ MCP servers. What those change is saved at once, apart from tools that ask someone first',
} satisfies Record<
  NonNullable<Awaited<ReturnType<typeof describeAgent>>>['permissions'][number],
  string
>;

/** Sends the person's answer. The client then goes back to the agent. */
async function answerAgent(answer: { accept: boolean; oauth_query: string }) {
  const result = await authClient
    .$fetch('/oauth2/consent', { method: 'POST', body: answer })
    .catch(() => null);

  if (!result) {
    throw new Error('Unable to connect. Please try again.');
  }

  if (result.error) {
    throw new Error(
      result.error.status === 400
        ? agentRequestExpired
        : 'Unable to send your answer. Please try again.',
    );
  }
}

function ConnectAgentPage() {
  const agent = Route.useLoaderData();
  const { request } = Route.useSearch();
  const hydrated = useHydrated();
  const answer = useMutation({ mutationFn: answerAgent });

  if (!agent) {
    return (
      <ConnectAgentLayout>
        <Alert variant='destructive'>
          <AlertDescription>
            Texivora can’t connect this agent. Go back to it and try again.
          </AlertDescription>
        </Alert>
      </ConnectAgentLayout>
    );
  }

  const sent = answer.isPending || answer.isSuccess;

  return (
    <ConnectAgentLayout>
      <div className='space-y-6'>
        <div className='space-y-2 text-sm'>
          <p>
            <strong>{agent.name}</strong>{' '}
            <span className='text-muted-foreground'>({agent.host})</span> asks
            to:
          </p>
          <ul className='list-disc space-y-1 pl-5'>
            {agent.permissions.map((permission) => (
              <li key={permission}>{permissionLabels[permission]}</li>
            ))}
          </ul>
          <p className='text-muted-foreground'>
            You’re signed in as {agent.userEmail}.
          </p>
        </div>
        <Alert variant='warning'>
          <AlertTitle>Did you just start this yourself?</AlertTitle>
          <AlertDescription>
            Only allow it if you did. Otherwise, someone else may be trying to
            get into your projects.
          </AlertDescription>
        </Alert>
        {answer.isError ? (
          <Alert variant='destructive'>
            <AlertDescription>{answer.error.message}</AlertDescription>
          </Alert>
        ) : null}
        <div className='flex gap-3'>
          <Button
            type='button'
            variant='outline'
            className='flex-1'
            disabled={!hydrated || sent}
            onClick={() =>
              answer.mutate({ accept: false, oauth_query: request })
            }
          >
            Don’t allow
          </Button>
          <Button
            type='button'
            className='flex-1'
            disabled={!hydrated || sent}
            onClick={() =>
              answer.mutate({ accept: true, oauth_query: request })
            }
          >
            Allow
          </Button>
        </div>
      </div>
    </ConnectAgentLayout>
  );
}
