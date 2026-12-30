import { HostContent } from '@texivora/plugin-sdk-react';
import type { ReactNode } from 'react';
import { PaneBoundary } from '../$projectId/-layout';
import { PluginScreenLoading } from './plugin-screen';

/**
 * Around a screen that is a plugin but still uses code of Studio. It shows the
 * screen as loading until its data is there, and lets someone try again.
 */
export function StudioScreenBoundary({
  subject,
  children,
}: {
  /** What the screen shows, for its error message. */
  subject: string;
  children: ReactNode;
}) {
  return (
    <HostContent>
      <PaneBoundary subject={subject} loading={<PluginScreenLoading />}>
        {children}
      </PaneBoundary>
    </HostContent>
  );
}
