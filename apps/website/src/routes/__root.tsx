import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from '@tanstack/react-router';
import { faviconLinks } from '@texivora/ui/lib/favicon';
import stylesheet from '../styles/app.css?url';
import { RootError } from './-components/error';
import { NotFound } from './-components/not-found';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Texivora: design and publish your site' },
      {
        name: 'description',
        content:
          'A visual site builder with a content database built in. Draw your pages, fill them with your own content and publish them.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: stylesheet },
      ...faviconLinks,
      // A local copy only offers its labeled icon.
      ...(import.meta.env.DEV
        ? []
        : [
            {
              rel: 'icon',
              href: '/favicon.ico',
              type: 'image/x-icon',
              sizes: '96x96',
            },
          ]),
    ],
  }),
  component: Root,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

function Root() {
  return (
    <html lang='en'>
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
