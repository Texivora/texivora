import { core } from '@texivora/core-plugin';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import type { ReactNode } from 'react';
import { PageContext } from './page';
import { PlainLayout } from './plain-layout';

/** The empty screen, which a layout fills. Of several, the first one does. */
export function StudioScreen({ children }: { children: ReactNode }) {
  const [layout] = useContributions(core, 'screen');
  const plain = <PlainLayout>{children}</PlainLayout>;

  return (
    <PageContext value={children}>
      {layout ? (
        <PluginView
          plugin={layout.plugin}
          view={layout.value.view}
          failed={plain}
        />
      ) : (
        plain
      )}
    </PageContext>
  );
}
