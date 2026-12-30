import { Link } from '@tanstack/react-router';
import { Heading, Stack } from '@texivora/base-ui-plugin';
import { defineViews } from '@texivora/plugin-sdk-react';
import { Button } from '@texivora/ui/components/button';
import { useResourceLabel } from '../../routes/_studio/-components/tabs/label';
import { useStudioTabs } from '../../routes/_studio/-components/tabs/state';
import { recent } from './index';

function RecentItem({ href }: { href: string }) {
  const { name, context, icon } = useResourceLabel(href);

  return (
    <Button
      asChild
      variant='ghost'
      className='flex w-full cursor-pointer justify-start gap-3'
    >
      <Link to={href}>
        {icon}
        <span>{name}</span>
        <span className='ml-auto text-xs text-muted-foreground'>{context}</span>
      </Link>
    </Button>
  );
}

function List() {
  const { recent } = useStudioTabs();

  return (
    recent.length > 0 && (
      <Stack gap='medium'>
        <Heading level='2' content='Recent' />
        <div className='space-y-1'>
          {recent.map((href) => (
            <RecentItem key={href} href={href} />
          ))}
        </div>
      </Stack>
    )
  );
}

export const views = defineViews(recent, { list: List });
