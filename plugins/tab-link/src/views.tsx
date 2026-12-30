import {
  defineViews,
  PluginView,
  useContributions,
  usePlugin,
} from '@texivora/plugin-sdk-react';
import { screenAddress, tabs } from '@texivora/tabs-plugin';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { SquareArrowOutUpRight } from 'lucide-react';
import type { ComponentType } from 'react';
import { tabLink } from './index';

function Link({
  projectId,
  location,
  opens,
  item: Item,
}: {
  projectId: string;
  location: string;
  opens: string;
  item: ComponentType<{ href: string; isActive: boolean }>;
}) {
  const { action } = usePlugin(tabs);
  const more = useContributions(tabLink, 'menu').filter(({ value }) =>
    value.screens.includes(opens),
  );
  const href = screenAddress({ projectId, screen: opens });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className='flex'>
          {/* A click, and one with Ctrl or the middle button, follow it as
              they do any link. */}
          <Item
            href={href}
            isActive={location === href || location.startsWith(`${href}/`)}
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem asChild className='cursor-pointer'>
          {/* A link, so that the menu of a browser can copy it. */}
          <a
            href={href}
            onClick={(event) => {
              // The menu stays open when the click itself is prevented.
              event.nativeEvent.preventDefault();
              void action('open', { projectId, screen: opens });
            }}
          >
            <SquareArrowOutUpRight />
            Open in new tab
          </a>
        </ContextMenuItem>
        {more.map(({ id, plugin, value }) => (
          <PluginView
            key={id}
            plugin={plugin}
            view={value.view}
            props={{ projectId }}
          />
        ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export const views = defineViews(tabLink, { link: Link });
