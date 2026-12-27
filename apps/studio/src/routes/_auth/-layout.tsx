import { defineResourceLayout } from '@jfdevelops/react-layout';
import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { Badge } from '@texivora/ui/components/badge';
import { Brand } from '@texivora/ui/components/brand';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { z } from 'zod';
import { websiteUrl } from '../../lib/website';

export const authLayouts = defineResourceLayout.withLayout({
  resources: [
    'login',
    'signup',
    'forgotPassword',
    'resetPassword',
    'connectAgent',
    'unknownAgent',
  ],
  options: {
    title: z.string(),
    description: z.string(),
    footer: reactNode(),
  },
  shell: {
    render: function AuthShellRender(_props, { children }) {
      return (
        <main className='grid min-h-svh lg:grid-cols-2'>
          <div className='flex flex-col p-6 md:p-10'>
            <a
              href={websiteUrl}
              className='flex items-center gap-2 text-xl font-semibold text-primary'
            >
              <Brand />
            </a>
            <div className='flex flex-1 items-center justify-center py-12'>
              {children}
            </div>
          </div>
          <aside className='m-5 hidden flex-col justify-center rounded-2xl bg-accent p-16 lg:flex'>
            <Badge className='w-fit border-transparent bg-brand-orange text-brand-ink'>
              A home for your applications
            </Badge>
            <h2 className='my-8 text-6xl font-semibold tracking-tight text-primary'>
              A clear view.
              <br />A solid foundation.
            </h2>
            <p className='max-w-sm text-muted-foreground'>
              Bring your client work together, with access that stays in the
              right hands.
            </p>
          </aside>
        </main>
      );
    },
  },
  layout: {
    props: {
      include: { title: true, description: true, footer: true },
      custom: { children: reactNode() },
    },
    composables: (create) => ({
      Header: create({
        name: ({ capitalize, resource }) => `${capitalize(resource)}Header`,
        wrapWith: CardHeader,
      }),
      Content: create({
        name: ({ capitalize, resource }) => `${capitalize(resource)}Content`,
        wrapWith: CardContent,
      }),
      Footer: create({
        name: ({ capitalize, resource }) => `${capitalize(resource)}Footer`,
        wrapWith: CardFooter,
      }),
    }),
    render: function AuthPage(
      { title, description, footer, children },
      { composables },
    ) {
      return (
        <Card className='w-full max-w-md'>
          <composables.Header>
            <CardTitle>
              <h1 className='text-2xl tracking-tight'>{title}</h1>
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </composables.Header>
          <composables.Content>{children}</composables.Content>
          <composables.Footer className='justify-center'>
            {footer}
          </composables.Footer>
        </Card>
      );
    },
  },
});

export const { Shell: AuthShell, createResourceLayout: createAuthLayout } =
  authLayouts;
