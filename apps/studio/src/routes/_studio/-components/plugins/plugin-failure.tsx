import {
  type FeaturePlugin,
  isSamePlugin,
  ViewNotLoadedError,
} from '@texivora/plugin-sdk';
import type { ViewFailure } from '@texivora/plugin-sdk-react';
import { Button } from '@texivora/ui/components/button';
import { useEffect, useRef, useState } from 'react';
import {
  canTurnOff,
  isPluginOff,
  readPluginsOff,
  turnPluginsOff,
  usePluginsOff,
} from '../../../../lib/plugins-off';
import { studioLayout } from '../../../../plugins/studio-layout';
import {
  attemptsText,
  FailedPlugin,
  problemOf,
  ReinstallButton,
} from '../../../-components/plugin-problem';
import { hasUnsavedForms } from '../../-hooks/unsaved-form';
import { notify } from '../../-utils/notify';
import { flushAutosave } from '../../projects/-components/editor/autosave';

const openedAt = Date.now();
const turnedOffNotice = 'plugins-turned-off';

/** Those that Studio turned off since it was opened, except its layout. */
function turnedOff(off: ReturnType<typeof readPluginsOff>) {
  return off.flatMap(({ name, problem }) =>
    // Without its layout, Studio says so on every page.
    problem && problem.at >= openedAt && name !== studioLayout.name
      ? [{ name, ...problem }]
      : [],
  );
}

/** One notice for all of them, however many fail at once. */
function tellTurnedOff() {
  const [first, ...others] = turnedOff(readPluginsOff());

  if (!first) {
    return notify.dismiss(turnedOffNotice);
  }

  notify.problem(
    turnedOffNotice,
    others.length > 0
      ? `${others.length + 1} plugins were turned off`
      : `${first.name} was turned off`,
    <TurnedOff />,
  );
}

function TurnedOff() {
  const plugins = turnedOff(usePluginsOff());
  const { length } = plugins;
  const last = useRef(length);

  useEffect(() => {
    // Its title says how many there are.
    if (last.current !== length) {
      last.current = length;
      tellTurnedOff();
    }
  }, [length]);

  return (
    <div className='grid max-h-72 gap-3 overflow-y-auto'>
      {plugins.map(({ name, attempts, message }) => (
        <FailedPlugin
          key={name}
          name={length > 1 ? name : undefined}
          note={attemptsText(attempts)}
          message={message}
          action={<ReinstallButton name={name} />}
        />
      ))}
    </div>
  );
}

type Missing = { name: string; attempts: number; message: string };

const missingNotice = 'plugins-missing';
/** Those that are not there since Studio was opened, though they are on. */
const missing = new Map<string, Missing>();

/** Loads Studio again, and asks first if a form would lose what is in it. */
function RefreshButton() {
  const [isAsking, setIsAsking] = useState(false);

  async function refresh() {
    await flushAutosave();

    if (hasUnsavedForms() && !isAsking) {
      setIsAsking(true);

      return;
    }

    window.location.reload();
  }

  return (
    <div className='flex items-center gap-4'>
      <p role='status' className='min-w-0 flex-1 text-xs'>
        {isAsking && 'You lose what you typed in a form and did not save.'}
      </p>
      <Button size='sm' onClick={() => void refresh()}>
        {isAsking ? 'Refresh anyway' : 'Refresh'}
      </Button>
    </div>
  );
}

/** One notice for all of them too, as one refresh is for all. */
function tellMissing(plugin: Missing, isNotLoaded: boolean) {
  missing.set(plugin.name, plugin);
  const plugins = [...missing.values()];
  const what = isNotLoaded ? 'could not be loaded' : 'stopped working';

  notify.problem(
    missingNotice,
    plugins.length > 1
      ? `${plugins.length} plugins are not working`
      : `${plugin.name} ${what}`,
    <div className='grid gap-3'>
      <div className='grid max-h-72 gap-3 overflow-y-auto'>
        {plugins.map(({ name, attempts, message }) => (
          <FailedPlugin
            key={name}
            name={plugins.length > 1 ? name : undefined}
            note={attemptsText(attempts)}
            message={message}
          />
        ))}
      </div>
      <RefreshButton />
    </div>,
  );
}

function isNotLoaded(error: unknown) {
  return (
    error instanceof ViewNotLoadedError ||
    (error instanceof Error && error.cause instanceof ViewNotLoadedError)
  );
}

/** The plugin that failed, which can be one that `plugin` only uses. */
function failedPlugin({
  plugin,
  view: { component },
}: Pick<ViewFailure, 'plugin' | 'view'>): FeaturePlugin {
  const used =
    component.uses === undefined ? undefined : plugin.uses?.[component.uses];

  return used?.type === 'feature' && canTurnOff(used) ? used : plugin;
}

/**
 * What Studio does about a plugin that still fails after it was tried again:
 * it goes on without it, and says so.
 */
export function handlePluginFailure({ error, attempts, ...view }: ViewFailure) {
  const plugin = failedPlugin(view);
  const { name } = plugin;
  const message = problemOf(error);

  // Others need this one, and nothing is wrong with them.
  if (isPluginOff(plugin)) {
    return;
  }

  // Nothing is wrong with a plugin that was not loaded, so that one stays.
  if (isNotLoaded(error) || !canTurnOff(plugin)) {
    return tellMissing({ name, attempts, message }, isNotLoaded(error));
  }

  turnPluginsOff([name], { message, attempts });

  if (!isSamePlugin(plugin, studioLayout)) {
    tellTurnedOff();
  }
}
