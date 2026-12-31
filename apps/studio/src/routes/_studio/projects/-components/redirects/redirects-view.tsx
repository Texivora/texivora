import { useSuspenseQuery } from '@tanstack/react-query';
import { useSiteApp } from '../../-hooks/site-app';
import { pagesQueryOptions } from '../../-utils/pages';
import { redirectsQueryOptions } from '../../-utils/redirects';
import { SiteSection, SiteSectionList } from '../site-section';
import { AddRedirect } from './add-redirect';
import { RedirectRow } from './redirect-row';
import { RedirectsIntro } from './redirects-intro';

/** Where a site sends its old addresses, also in what Publish opens. */
export function Redirects() {
  const { projectId, partId } = useSiteApp();
  const redirects = useSuspenseQuery(
    redirectsQueryOptions(projectId, partId),
  ).data;
  const pages = useSuspenseQuery(pagesQueryOptions(projectId, partId)).data;
  const taken = new Map<string, string>(
    pages.flatMap(({ slug, name }) => (slug ? [[`/${slug}`, name]] : [])),
  );

  return (
    <>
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
    </>
  );
}

export function RedirectsView() {
  return (
    <SiteSection aria-label='Redirects'>
      <Redirects />
    </SiteSection>
  );
}
