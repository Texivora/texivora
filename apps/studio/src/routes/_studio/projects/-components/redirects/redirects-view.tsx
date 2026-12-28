import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { pagesQueryOptions } from '../../-utils/pages';
import { redirectsQueryOptions } from '../../-utils/redirects';
import { SiteSection, SiteSectionList } from '../site-section';
import { AddRedirect } from './add-redirect';
import { RedirectRow } from './redirect-row';
import { RedirectsIntro } from './redirects-intro';

const redirectsRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/redirects',
);

/** Where a site sends its old addresses. */
export function RedirectsView() {
  const { projectId, partId } = redirectsRoute.useParams();
  const redirects = useSuspenseQuery(
    redirectsQueryOptions(projectId, partId),
  ).data;
  const pages = useSuspenseQuery(pagesQueryOptions(projectId, partId)).data;
  const taken = new Map<string, string>(
    pages.flatMap(({ slug, name }) => (slug ? [[`/${slug}`, name]] : [])),
  );

  return (
    <SiteSection aria-label='Redirects'>
      <RedirectsIntro />
      <AddRedirect />
      {redirects.length > 0 && (
        <SiteSectionList>
          {redirects.map((redirect) => (
            <li key={redirect.source}>
              <RedirectRow
                redirect={redirect}
                page={taken.get(redirect.source)}
              />
            </li>
          ))}
        </SiteSectionList>
      )}
    </SiteSection>
  );
}
