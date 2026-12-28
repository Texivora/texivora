import { CopyButton } from '@texivora/ui/components/copy-button';
import { AgentIcon } from './agent-icon';

/** What to tell an agent, to copy. */
export function AgentPrompt({ prompt }: { prompt: string }) {
  return (
    <div className='space-y-2 text-sm'>
      <div className='flex items-center justify-between gap-4'>
        <p className='font-medium'>Prompt</p>
        <CopyButton value={prompt} aria-label='Copy the prompt' />
      </div>
      <p className='rounded-lg bg-muted p-3 text-xs break-words whitespace-pre-wrap'>
        {prompt}
      </p>
    </div>
  );
}

/** How to connect one agent, with what that needs to copy. */
export function AgentSetup({
  name,
  how,
  copy,
}: {
  name: string;
  how: string;
  copy: string;
}) {
  return (
    <div className='space-y-2 text-sm'>
      <div className='flex items-center justify-between gap-4'>
        <p className='flex items-center gap-2 font-medium'>
          <AgentIcon agent={name} />
          {name}
        </p>
        <CopyButton value={copy} aria-label={`Copy this for ${name}`} />
      </div>
      <p className='text-muted-foreground'>{how}</p>
      <pre className='overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs'>
        {copy}
      </pre>
    </div>
  );
}
