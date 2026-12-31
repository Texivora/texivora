import { useDebouncer } from '@tanstack/react-pacer';
import { getRouteApi } from '@tanstack/react-router';
import { isSamePlugin } from '@texivora/plugin-sdk';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { Button } from '@texivora/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@texivora/ui/components/collapsible';
import { SearchInput } from '@texivora/ui/components/search-input';
import { ChevronDown } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import {
  shownPlugins,
  turnPluginsOff,
  turnPluginsOn,
  usePluginsOff,
} from '../../lib/plugins-off';
import { studioLayout } from '../../plugins/studio-layout';
import { attemptsText, FailedPlugin, ReinstallButton } from './plugin-problem';

const route = getRouteApi('/recovery');

const time = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function descriptionOf(name: string) {
  return shownPlugins.find((plugin) => plugin.name === name)?.about
    ?.description;
}

/** A plugin, what it says about itself, and the one thing to do with it. */
function PluginRow({ name, action }: { name: string; action: ReactNode }) {
  return (
    <li className='flex items-center gap-4 px-4 py-3'>
      <div className='min-w-0 flex-1'>
        <p className='text-sm font-medium'>{name}</p>
        <p className='text-xs text-muted-foreground'>{descriptionOf(name)}</p>
      </div>
      {action}
    </li>
  );
}

function PluginRows({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <ul aria-label={label} className='divide-y rounded-lg border bg-card'>
      {children}
    </ul>
  );
}

/** What someone looks for, sent to the address once typing pauses. */
function PluginSearch() {
  const { plugins = '' } = route.useSearch();
  const navigate = route.useNavigate();
  const [draft, setDraft] = useState({ source: plugins, value: plugins });
  const sender = useDebouncer(
    async (value: string, source: string) => {
      // Someone went back before it was sent.
      if (source !== plugins) {
        return;
      }

      await navigate({ search: { plugins: value }, replace: true });
      setDraft((current) =>
        current.value === value ? { source: value, value } : current,
      );
    },
    { wait: 200 },
  );

  return (
    <SearchInput
      aria-label='Search plugins'
      placeholder='Such as sidebar or theme'
      // The address wins when it changes from elsewhere, such as going back.
      value={draft.source === plugins ? draft.value : plugins}
      onValueChange={(value) => {
        setDraft({ source: plugins, value });
        sender.maybeExecute(value, plugins);
      }}
    />
  );
}

/** Every plugin that is on, for a problem that Studio did not notice. */
function TurnOffYourself({ off }: { off: readonly string[] }) {
  const { plugins } = route.useSearch();
  const navigate = route.useNavigate();
  const wanted = (plugins ?? '').trim().toLowerCase();
  const on = shownPlugins.filter(({ name }) => !off.includes(name));
  const found = on.filter(({ name }) =>
    `${name} ${descriptionOf(name) ?? ''}`.toLowerCase().includes(wanted),
  );
  // Without a layout, Studio has no menus.
  const others = on.filter((plugin) => !isSamePlugin(plugin, studioLayout));

  return (
    <Collapsible
      open={plugins !== undefined}
      onOpenChange={(open) =>
        void navigate({
          search: { plugins: open ? '' : undefined },
          replace: true,
        })
      }
      className='grid gap-3'
    >
      <CollapsibleTrigger asChild>
        <Button variant='ghost' className='group justify-between px-2'>
          Is something else broken?
          <ChevronDown className='transition-transform group-data-[state=open]:rotate-180' />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className='grid gap-3'>
        <PluginSearch />
        {found.length > 0 ? (
          <div className='max-h-80 overflow-y-auto rounded-lg'>
            <PluginRows label='Plugins that are on'>
              {found.map(({ name }) => (
                <PluginRow
                  key={name}
                  name={name}
                  action={
                    <Button
                      size='sm'
                      variant='outline'
                      aria-label={`Turn off ${name}`}
                      onClick={() => turnPluginsOff([name])}
                    >
                      Turn off
                    </Button>
                  }
                />
              ))}
            </PluginRows>
          </div>
        ) : (
          <p className='px-2 text-sm'>No plugin is called that.</p>
        )}
        {others.length > 0 && (
          <Button
            variant='outline'
            className='justify-self-start'
            onClick={() => turnPluginsOff(others.map(({ name }) => name))}
          >
            Turn off all but the layout
          </Button>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

function headingOf(broken: readonly { name: string }[]) {
  switch (broken.length) {
    case 0:
      return 'Studio found no problem';
    case 1:
      return `${broken[0]?.name} was turned off`;
    default:
      return `${broken.length} plugins were turned off`;
  }
}

/**
 * Says what is wrong with Studio in this browser, and mends it. It uses nothing
 * of a plugin but what it says about itself, so it works whatever is wrong.
 */
export function Recovery() {
  const off = usePluginsOff();
  const broken = off.flatMap(({ name, problem }) =>
    problem ? [{ name, problem }] : [],
  );
  const chosen = off.filter(({ problem }) => !problem);

  return (
    <main className='flex min-h-svh justify-center bg-muted/30 px-6 py-[12vh]'>
      <div className='grid w-full max-w-xl content-start gap-6'>
        <header className='grid gap-3'>
          <BrandMark className='size-10 rounded-xl' />
          <h1 className='text-2xl font-semibold tracking-tight'>
            {headingOf(broken)}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {broken.length > 0
              ? 'The rest of Studio still works.'
              : 'A plugin that fails shows up here.'}
          </p>
        </header>
        {broken.length > 0 && (
          <PluginRows label='Plugins that failed'>
            {broken.map(({ name, problem }) => (
              <li key={name} className='px-4 py-3'>
                <FailedPlugin
                  name={name}
                  note={`${attemptsText(problem.attempts)} · ${time.format(problem.at)}`}
                  message={problem.message}
                  action={<ReinstallButton name={name} />}
                />
              </li>
            ))}
          </PluginRows>
        )}
        {chosen.length > 0 && (
          <section className='grid gap-2'>
            <div className='flex items-center justify-between'>
              <h2 className='text-sm font-medium'>Turned off by you</h2>
              {chosen.length > 1 && (
                <Button
                  size='sm'
                  variant='ghost'
                  onClick={() => turnPluginsOn(chosen.map(({ name }) => name))}
                >
                  Turn all on
                </Button>
              )}
            </div>
            <PluginRows label='Plugins that you turned off'>
              {chosen.map(({ name }) => (
                <PluginRow
                  key={name}
                  name={name}
                  action={
                    <Button
                      size='sm'
                      variant='outline'
                      aria-label={`Turn on ${name}`}
                      onClick={() => turnPluginsOn([name])}
                    >
                      Turn on
                    </Button>
                  }
                />
              ))}
            </PluginRows>
          </section>
        )}
        <Button asChild className='justify-self-start'>
          {/* A full load, so nothing of the failed one is left. */}
          <a href='/'>Open Studio</a>
        </Button>
        <TurnOffYourself off={off.map(({ name }) => name)} />
      </div>
    </main>
  );
}
