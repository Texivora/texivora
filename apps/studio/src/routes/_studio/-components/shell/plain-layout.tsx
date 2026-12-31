import { Link } from '@tanstack/react-router';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { Button } from '@texivora/ui/components/button';
import { SidebarProvider } from '@texivora/ui/components/sidebar';
import type { ReactNode } from 'react';
import { turnPluginsOn, usePluginOff } from '../../../../lib/plugins-off';
import { studioLayout } from '../../../../plugins/studio-layout';
import {
  attemptsText,
  ReinstallButton,
} from '../../../-components/plugin-problem';
import { PageBoundary } from './page-boundary';

/**
 * Studio without its layout plugin, so that people can go on with the page they
 * are on. It draws nothing of a plugin, as that could fail as well.
 */
export function PlainLayout({ children }: { children: ReactNode }) {
  const problem = usePluginOff(studioLayout)?.problem;

  return (
    <SidebarProvider open={false}>
      <div className='flex h-dvh min-w-0 flex-1 flex-col'>
        <header className='flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2 text-sm'>
          <Link to='/projects' aria-label='Projects'>
            <BrandMark className='size-8 rounded-lg' />
          </Link>
          <p role='status' className='min-w-0 flex-1'>
            {studioLayout.name} was turned off
            {problem && (
              <span className='text-muted-foreground'>
                {' · '}
                {attemptsText(problem.attempts)}
              </span>
            )}
          </p>
          <Button size='sm' variant='outline' asChild>
            <Link to='/recovery'>Details</Link>
          </Button>
          {problem ? (
            <ReinstallButton name={studioLayout.name} />
          ) : (
            <Button
              size='sm'
              onClick={() => turnPluginsOn([studioLayout.name])}
            >
              Turn on
            </Button>
          )}
        </header>
        <main className='min-h-0 flex-1 overflow-auto'>
          <PageBoundary>{children}</PageBoundary>
        </main>
      </div>
    </SidebarProvider>
  );
}
