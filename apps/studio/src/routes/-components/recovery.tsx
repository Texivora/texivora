import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { Label } from '@texivora/ui/components/label';
import { Switch } from '@texivora/ui/components/switch';
import { useId } from 'react';
import {
  keepPluginsOff,
  shownPlugins,
  usePluginsOff,
} from '../../lib/plugins-off';

function PluginSwitch({ name }: { name: string }) {
  const off = usePluginsOff();
  const id = useId();

  return (
    <li className='flex items-center justify-between gap-4 py-2'>
      <Label htmlFor={id}>{name}</Label>
      <Switch
        id={id}
        checked={!off.includes(name)}
        onCheckedChange={(isOn) =>
          keepPluginsOff(
            isOn ? off.filter((other) => other !== name) : [...off, name],
          )
        }
      />
    </li>
  );
}

/**
 * What Studio shows when its layout can't be drawn. It uses nothing of a
 * plugin but the name, so it works whatever is wrong with one.
 */
export function Recovery() {
  const off = usePluginsOff();
  const isAllOff = shownPlugins.every(({ name }) => off.includes(name));

  return (
    <main className='flex min-h-svh items-center justify-center p-6'>
      <Card className='w-full max-w-md'>
        <CardHeader>
          <CardTitle>
            <h1>Recover Studio</h1>
          </CardTitle>
          <CardDescription>
            If Studio does not open, or a part of it is broken, a plugin can be
            the cause. Turn it off here and open Studio again. This only changes
            what you see in this browser. To turn it on again, come back to
            /recovery.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className='divide-y'>
            {shownPlugins.map(({ name }) => (
              <PluginSwitch key={name} name={name} />
            ))}
          </ul>
        </CardContent>
        <CardFooter className='gap-2'>
          <Button asChild>
            {/* A full load, so nothing of the failed one is left. */}
            <a href='/'>Open Studio</a>
          </Button>
          <Button
            variant='outline'
            onClick={() =>
              keepPluginsOff(
                isAllOff ? [] : shownPlugins.map(({ name }) => name),
              )
            }
          >
            {isAllOff ? 'Turn all on' : 'Turn all off'}
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
