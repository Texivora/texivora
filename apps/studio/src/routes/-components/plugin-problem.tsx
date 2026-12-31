import {
  isPluginError,
  isSamePlugin,
  ViewNotLoadedError,
} from '@texivora/plugin-sdk';
import type { ViewFailure } from '@texivora/plugin-sdk-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@texivora/ui/components/accordion';
import { Button } from '@texivora/ui/components/button';
import { CopyButton } from '@texivora/ui/components/copy-button';
import { type ReactNode, useEffect } from 'react';
import {
  canTurnOff,
  turnPluginsOff,
  turnPluginsOn,
  usePluginsOff,
} from '../../lib/plugins-off';
import { studioLayout } from '../../plugins/studio-layout';
import { notify } from '../_studio/-utils/notify';

/** What failed, as exactly as the error of a plugin says it. */
export function problemOf(error: unknown): string {
  if (!(error instanceof Error)) {
    return 'It failed without saying why';
  }

  // The error of a plugin says which part failed, and its cause says how.
  return isPluginError(error) &&
    error.cause instanceof Error &&
    !isPluginError(error.cause)
    ? `${error.message}: ${error.cause.message}`
    : error.message;
}

export function attemptsText(attempts: number) {
  return attempts === 1 ? 'Failed once' : `Failed ${attempts} times`;
}

/** The error itself, for whoever looks for it, to read and to pass on. */
export function TechnicalDetails({ message }: { message: string }) {
  return (
    <Accordion type='single' collapsible className='min-w-0'>
      <AccordionItem value='details'>
        <AccordionTrigger className='-ml-1 flex-none px-1 text-xs text-muted-foreground'>
          Technical details
        </AccordionTrigger>
        <AccordionContent className='pt-1'>
          <div className='flex min-w-0 items-start gap-1 rounded-md border bg-background py-1 pr-1 pl-2.5'>
            <code className='min-w-0 flex-1 py-1 text-xs wrap-anywhere'>
              {message}
            </code>
            <CopyButton
              value={message}
              aria-label='Copy technical details'
              className='size-6 shrink-0'
            />
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** What failed and how often, with the one thing to do about it. */
export function FailedPlugin({
  name,
  note,
  message,
  action,
}: {
  name?: string | undefined;
  note: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className='grid gap-1'>
      <div className='flex items-center gap-4'>
        <div className='min-w-0 flex-1'>
          {name && <p className='text-sm font-medium'>{name}</p>}
          <p className='text-xs text-muted-foreground'>{note}</p>
        </div>
        {action}
      </div>
      <TechnicalDetails message={message} />
    </div>
  );
}

/** Puts back a plugin that was turned off, and draws it again. */
export function ReinstallButton({ name }: { name: string }) {
  return (
    <Button
      size='sm'
      aria-label={`Reinstall ${name}`}
      onClick={() => turnPluginsOn([name])}
    >
      Reinstall
    </Button>
  );
}

const openedAt = Date.now();
const turnedOffNotice = 'plugins-turned-off';

/** Those that Studio turned off since it was opened, except its layout. */
function useTurnedOff() {
  return usePluginsOff().flatMap(({ name, problem }) =>
    // Without its layout, Studio says so on every page.
    problem && problem.at >= openedAt && name !== studioLayout.name
      ? [{ name, ...problem }]
      : [],
  );
}

function TurnedOffTitle() {
  const plugins = useTurnedOff();

  return plugins.length === 1
    ? `${plugins[0]?.name} was turned off`
    : `${plugins.length} plugins were turned off`;
}

/** One notice for all of them, however many fail at once. */
function TurnedOff() {
  const plugins = useTurnedOff();
  const isEmpty = plugins.length === 0;

  useEffect(() => {
    if (isEmpty) {
      notify.dismiss(turnedOffNotice);
    }
  }, [isEmpty]);

  return (
    <div className='grid max-h-72 gap-3 overflow-y-auto'>
      {plugins.map(({ name, attempts, message }) => (
        <FailedPlugin
          key={name}
          name={plugins.length > 1 ? name : undefined}
          note={attemptsText(attempts)}
          message={message}
          action={<ReinstallButton name={name} />}
        />
      ))}
    </div>
  );
}

function isNotLoaded(error: unknown) {
  return (
    error instanceof ViewNotLoadedError ||
    (error instanceof Error && error.cause instanceof ViewNotLoadedError)
  );
}

/**
 * What Studio does about a plugin that still fails after it was tried again:
 * it goes on without it, and says so.
 */
export function handlePluginFailure({ plugin, error, attempts }: ViewFailure) {
  const { name } = plugin;
  const message = problemOf(error);

  // Nothing is wrong with a plugin that was not loaded, so that one stays.
  if (isNotLoaded(error) || !canTurnOff(plugin)) {
    notify.problem(
      `plugin-failed:${name}`,
      isNotLoaded(error)
        ? `${name} could not be loaded`
        : `${name} stopped working`,
      <FailedPlugin
        note={attemptsText(attempts)}
        message={message}
        action={
          <Button size='sm' onClick={() => window.location.reload()}>
            Refresh
          </Button>
        }
      />,
    );

    return;
  }

  turnPluginsOff([name], { message, attempts });

  if (!isSamePlugin(plugin, studioLayout)) {
    notify.problem(turnedOffNotice, <TurnedOffTitle />, <TurnedOff />);
  }
}
