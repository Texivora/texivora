import { getRouteApi } from '@tanstack/react-router';
import { fontName, fontStack } from '@texivora/kernel';
import { fontFileName, fontStylesheet } from '@texivora/page-renderer';
import { SelectItem } from '@texivora/ui/components/select';
import { fontUrl } from '../-utils/asset-files';
import { useProjectFonts } from '../-utils/fonts';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * Lets everything in Studio be drawn with the fonts of a project. A browser
 * only loads the files of those that something is drawn with.
 */
export function ProjectFonts() {
  const { projectId } = projectRoute.useParams();
  const fonts = useProjectFonts(projectId);

  return (
    <style>
      {fontStylesheet(fonts, (face) => fontUrl(projectId, fontFileName(face)))}
    </style>
  );
}

/** The fonts to choose from, with the current one also once it was removed. */
export function FontItems({ current }: { current: string }) {
  const { projectId } = projectRoute.useParams();
  const offered = useProjectFonts(projectId)
    .filter(({ isOffered }) => isOffered)
    .map(({ family }) => family);

  return [...new Set([...offered, current])].map((family) => (
    <SelectItem
      key={family}
      value={family}
      className='cursor-pointer'
      style={{ fontFamily: fontStack(family) }}
    >
      {fontName(family)}
    </SelectItem>
  ));
}
