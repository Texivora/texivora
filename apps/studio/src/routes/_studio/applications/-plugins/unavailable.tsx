import { Link, useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ApplicationsLayout } from '../../-layout';

export function PluginUnavailable() {
  const router = useRouter();

  return (
    <ApplicationsLayout.Detail
      title='Plugin unavailable'
      description='This plugin or application is unavailable, or your access has changed.'
    >
      <p role='alert' className='mb-4'>
        Unable to open this plugin. Check your access and try again.
      </p>
      <div className='flex gap-2'>
        <Button onClick={() => void router.invalidate()}>Try again</Button>
        <Button variant='outline' asChild>
          <Link to='/applications'>Applications</Link>
        </Button>
      </div>
    </ApplicationsLayout.Detail>
  );
}
