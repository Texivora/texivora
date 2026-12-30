import { useLocation, useParams } from '@tanstack/react-router';
import { useAllSiteScreens } from '../../-hooks/site-screens';

/** What the open screen of a site is called. */
export function SiteTitle() {
  const name = useLocation({
    select: ({ pathname }) => pathname.split('/').filter(Boolean)[4],
  });
  const { screen } = useParams({ strict: false });
  const screens = useAllSiteScreens();

  switch (name) {
    case 'domains':
      return 'Domains';
    case 'redirects':
      return 'Redirects';
    case 'site':
      return screens.find(({ key }) => key === screen)?.value.title;
    default:
      return 'Releases';
  }
}
