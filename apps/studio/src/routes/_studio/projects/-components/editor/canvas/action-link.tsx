import type { PageAction, PageDocument } from '@texivora/kernel';
import { actionHref, sectionAnchors } from '@texivora/page-renderer';
import { Button } from '@texivora/ui/components/button';
import type { ReactNode } from 'react';
import { scrollToSection } from './section-scroll';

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
