import { useQuery } from '@tanstack/react-query';
import { baseSizeClass, isAppPart, type PageDocument } from '@texivora/kernel';
import { applicationQueryOptions } from '../../../../-utils/queries';
import { previewDocument } from '../../../-utils/size-preview';
import { useCanvasTheme } from './theme';

/**
 * The size class an app's canvases show and the one it is designed in. The
 * shown class is the project's choice, or the base when none is chosen.
 */
export function useSizePreview(projectId: string, partId: string) {
  const { size, projectTheme } = useCanvasTheme();
  const kind = useQuery({
    ...applicationQueryOptions(),
    select: (projects) =>
      projects
        .find((project) => project.id === projectId)
        ?.parts.find((part) => part.id === partId)?.kind,
  }).data;
  const base = baseSizeClass(kind && isAppPart(kind) ? kind : 'web');
  const shown = size ?? base;

  return {
    size: shown,
    base,
    /** Whether the canvas shows a class other than the one it edits. */
    previewing: shown !== base,
    /** The project's theme, which adapting a page needs. */
    theme: projectTheme,
    preview: (document: PageDocument) =>
      previewDocument(document, shown, base, projectTheme),
  };
}

export type SizePreview = ReturnType<typeof useSizePreview>;
