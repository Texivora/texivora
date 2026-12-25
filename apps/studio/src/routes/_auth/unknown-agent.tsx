import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { createAuthLayout } from './-layout';

const UnknownAgentLayout = createAuthLayout({
  resource: 'unknownAgent',
  name: 'UnknownAgentLayout',
  title: 'This agent can’t connect yet.',
  description: 'Texivora works with Claude, Claude Code and Codex for now.',
  footer: (
    <p className='text-center text-sm text-muted-foreground'>
      Nothing was shared with the agent. You can close this page.
    </p>
  ),
});

/** Where the backend sends someone whose agent is not an approved one. */
export const Route = createFileRoute('/_auth/unknown-agent')({
  component: UnknownAgentPage,
});

function UnknownAgentPage() {
  return (
    <UnknownAgentLayout>
      <Button className='w-full' asChild>
        <Link to='/settings/$' params={{ _splat: 'agents' }}>
          See how to connect one
        </Link>
      </Button>
    </UnknownAgentLayout>
  );
}
