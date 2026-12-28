import { useNavigate } from '@tanstack/react-router';
import {
  nextOption,
  type PageAction,
  type PageDocument,
} from '@texivora/kernel';
import { actionHref, sectionAnchors } from '@texivora/page-renderer';
import { Button } from '@texivora/ui/components/button';
import type { ReactNode } from 'react';
import { usePluginAction } from '../../../-hooks/plugin-actions';
import { scrollToSection } from './section-scroll';
import { useCanvasTheme } from './theme';

/**
 * Follows an action in Preview. Links to sections and pages stay in Studio
 * instead of changing its address.
 */
export function ActionLink({
  action,
  model,
  label,
  className,
  onFollow,
  children,
}: {
  action: PageAction;
  model: PageDocument;
  /** Names a link without words of its own. */
  label?: string;
  className: string;
  onFollow?: ((pageId: string) => void) | undefined;
  children?: ReactNode;
}) {
  if (action.type === 'navigate') {
    return (
      <Button
        variant='ghost'
        type='button'
        className={className}
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          onFollow?.(action.pageId);
        }}
      >
        {children}
      </Button>
    );
  }

  if (action.type === 'plugin') {
    return (
      <PluginActionButton action={action} label={label} className={className}>
        {children}
      </PluginActionButton>
    );
  }

  return (
    <a
      href={actionHref(action, sectionAnchors(model))}
      className={className}
      aria-label={label}
      onClick={(event) => {
        if (action.type !== 'scrollTo') {
          return;
        }

        const root = model.nodes.find((node) => node.parentId === null);

        event.preventDefault();
        scrollToSection(
          event.currentTarget.closest('[data-page-surface]'),
          action.nodeId,
          model.nodes
            .filter((node) => node.parentId === root?.id)
            .map((node) => node.id),
        );
      }}
    >
      {children}
    </a>
  );
}

/** Does what an action of a plugin does, for the canvases in Studio. */
function PluginActionButton({
  action,
  label,
  className,
  children,
}: {
  action: PageAction;
  label: string | undefined;
  className: string;
  children: ReactNode;
}) {
  const { pluginAction } = usePluginAction(action);
  const { scheme } = useCanvasTheme();
  const navigate = useNavigate();

  return (
    <Button
      variant='ghost'
      type='button'
      className={className}
      aria-label={label || (children ? undefined : pluginAction?.label)}
      onClick={(event) => {
        event.stopPropagation();

        if (!pluginAction) {
          return;
        }

        const { value } = nextOption(pluginAction, scheme, scheme);
        void navigate({
          to: '.',
          resetScroll: false,
          search: (previous) => ({
            ...previous,
            // Without one, canvases show what the site starts in.
            scheme: value === 'system' ? undefined : value,
          }),
        });
      }}
    >
      {children}
    </Button>
  );
}
