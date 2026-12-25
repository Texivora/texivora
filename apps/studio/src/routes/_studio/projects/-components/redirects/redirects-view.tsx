import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { pagesQueryOptions } from '../../-utils/pages';
import { redirectsQueryOptions } from '../../-utils/redirects';
import { AddRedirect } from './add-redirect';
import { RedirectRow } from './redirect-row';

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
    <div className='min-h-0 flex-1 overflow-y-auto p-6'>
      <section
        aria-label='Redirects'
        className='mx-auto max-w-2xl space-y-4 text-sm'
      >
        <div className='space-y-1 text-muted-foreground'>
          <p>
            Keep old links working: send an address your site no longer has to a
            new one. Changes work right away.
          </p>
          <p>
            End both with <code>/*</code> to move everything below an address,
            such as <code>/blog/*</code> to <code>/posts/*</code>.
          </p>
        </div>
        <AddRedirect />
        {redirects.length > 0 && (
          <ul className='divide-y rounded-md border px-3'>
            {redirects.map((redirect) => (
              <li key={redirect.source}>
                <RedirectRow
                  redirect={redirect}
                  page={taken.get(redirect.source)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
