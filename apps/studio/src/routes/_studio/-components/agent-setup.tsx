import { CopyButton } from '@texivora/ui/components/copy-button';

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

/** The commands that connect one agent, to copy. */
export function AgentCommand({
  name,
  command,
}: {
  name: string;
  command: string;
}) {
  return (
    <div className='space-y-2 text-sm'>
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
  );
}
