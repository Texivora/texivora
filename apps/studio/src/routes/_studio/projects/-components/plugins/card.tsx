import { Badge } from '@texivora/ui/components/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { useProjectPermission } from '../../-hooks/project-access';
import type { ProjectPlugin } from '../../-utils/plugins';
import { PackIcon } from '../icons/drawing';
import { PluginInstallButton } from './install-button';

export function PluginCard({ plugin }: { plugin: ProjectPlugin }) {
  const canDesign = useProjectPermission('design');
  const { name, description, version, iconPack, installation } = plugin;

  return (
    <Card role='listitem' aria-label={name}>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          {name}
          {installation && <Badge variant='secondary'>Installed</Badge>}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        {canDesign && (
          <CardAction>
            <PluginInstallButton plugin={plugin} />
          </CardAction>
        )}
      </CardHeader>
      {iconPack && (
        <CardContent className='space-y-4'>
          <div className='flex flex-wrap gap-4'>
            {iconPack.samples.map((icon) => (
              <PackIcon key={icon.name} icon={icon} />
            ))}
          </div>
          <p className='text-xs text-muted-foreground'>
            Version {installation?.version ?? version} ·{' '}
            <a
              href={iconPack.license.url}
              target='_blank'
              rel='noreferrer'
              className='underline underline-offset-2'
            >
              {iconPack.license.name}
            </a>
            {iconPack.brands &&
              ' · Logos are trademarks of their owners, who may limit how you use them.'}
          </p>
        </CardContent>
      )}
    </Card>
  );
}
