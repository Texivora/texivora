import { elementPage, type PluginNode } from '@texivora/kernel';
import { elementVariables } from '@texivora/page-renderer';
import { cn } from '@texivora/ui/lib/utils';
import type { CSSProperties } from 'react';
import { useElementDrawing } from '../../../-hooks/page-elements';
import { useCanvasTheme } from './theme';

/**
 * What a plugin draws, with the same HTML and CSS as on the site. One that its
 * plugin can't draw shows that, since publishing will refuse it.
 */
export function CanvasPluginElement({
  node,
  isLive,
  onFollow,
}: {
  node: PluginNode;
  /** Whether the pointer reaches it, as it does on the site without a link. */
  isLive: boolean;
  onFollow?: ((pageId: string) => void) | undefined;
}) {
  const { theme } = useCanvasTheme();
  const drawing = useElementDrawing(node);

  if (!drawing) {
    return (
      <div
        data-missing-element
        className='pointer-events-none flex size-full items-center justify-center border border-dashed border-destructive p-2 text-center text-xs text-muted-foreground'
      >
        {node.plugin.name} can’t be drawn
      </div>
    );
  }

  return (
    <>
      {drawing.styles.map((css) => (
        <style key={css} href={`element ${css}`} precedence='plugins'>
          {css}
        </style>
      ))}
      <div
        inert={!isLive}
        className={cn(
          'grid size-full',
          isLive ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        style={elementVariables(theme) as CSSProperties}
        // A page of the project opens in Studio, which has other addresses.
        onClick={(event) => {
          const link = (event.target as Element).closest('a');
          const page = elementPage(link?.getAttribute('href') ?? '');

          if (page) {
            event.preventDefault();
            onFollow?.(page.pageId);
          }
        }}
        // Its texts are escaped, and what a plugin draws runs no code.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: see above.
        dangerouslySetInnerHTML={{ __html: drawing.html }}
      />
    </>
  );
}
