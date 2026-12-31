import type { WaitingCall } from '@texivora/core-plugin';
import {
  SettingsHeader,
  SettingsItem,
  SettingsList,
  SettingsSection,
} from '@texivora/settings-ui-plugin';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { reasonOf, useDecideCall, useWaitingCalls } from './use-tools';

const time = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function CallRow({
  call: { id, title, agent, person, askedAt, isOutdated, steps },
}: {
  call: WaitingCall;
}) {
  const decide = useDecideCall();
  const isAccepting = decide.isPending && decide.variables.isAccepted;

  return (
    <SettingsItem>
      <article aria-label={title} className='grid gap-3 px-4 py-3 text-sm'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div>
            <h3 className='font-medium'>{title}</h3>
            <p className='text-xs text-muted-foreground'>
              {agent}, for {person} ·{' '}
              <time dateTime={new Date(askedAt).toISOString()}>
                {time.format(askedAt)}
              </time>
            </p>
          </div>
          <div className='flex gap-2'>
            <Button
              size='sm'
              variant='ghost'
              disabled={decide.isPending}
              onClick={() => decide.mutate({ id, isAccepted: false })}
            >
              Discard
            </Button>
            <Button
              size='sm'
              disabled={decide.isPending || isOutdated}
              onClick={() => decide.mutate({ id, isAccepted: true })}
            >
              {isAccepting && <Spinner />} Accept
            </Button>
          </div>
        </div>
        <ol className='grid gap-2'>
          {steps.map(({ label, values }, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: steps have no ID here, and never move.
            <li key={index} className='grid gap-1'>
              <span>{label}</span>
              <dl className='grid grid-cols-[minmax(0,1fr)_minmax(0,3fr)] gap-x-4 gap-y-1 text-xs'>
                {values.map((value) => (
                  <div key={value.label} className='contents'>
                    <dt className='text-muted-foreground'>{value.label}</dt>
                    <dd
                      // Someone reads all of it, also with the keyboard.
                      // biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls.
                      tabIndex={value.value.length > 300 ? 0 : undefined}
                      className='max-h-60 overflow-y-auto break-words whitespace-pre-wrap'
                    >
                      {value.address ? (
                        <a
                          href={value.address}
                          download={value.value}
                          className='underline underline-offset-4'
                        >
                          Download {value.value}
                        </a>
                      ) : (
                        value.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
        {isOutdated && (
          <Alert variant='warning'>
            <AlertDescription>
              This tool was changed since. Discard this, and ask the agent
              again.
            </AlertDescription>
          </Alert>
        )}
        {decide.isError && (
          <Alert variant='destructive'>
            <AlertDescription>{reasonOf(decide.error)}</AlertDescription>
          </Alert>
        )}
      </article>
    </SettingsItem>
  );
}

/** What agents want to do, which only happens once someone accepts it. */
export function WaitingCalls({ projectId }: { projectId: string }) {
  const calls = useWaitingCalls(projectId);

  if (calls.isError) {
    return (
      <Alert variant='destructive'>
        <AlertDescription>{reasonOf(calls.error)}</AlertDescription>
      </Alert>
    );
  }

  return calls.data && calls.data.length > 0 ? (
    <SettingsSection title='Waiting for you'>
      <SettingsHeader title='Waiting for you' />
      <SettingsList>
        {calls.data.map((call) => (
          <CallRow key={call.id} call={call} />
        ))}
      </SettingsList>
    </SettingsSection>
  ) : null;
}
