import { createFileRoute, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Brand } from '@texivora/ui/components/brand';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { ArrowRight, Boxes, ExternalLink, ShieldCheck } from 'lucide-react';
import { studioLink } from '../lib/studio';

export const Route = createFileRoute('/')({ component: LandingPage });

function LandingPage() {
  return (
    <div className='min-h-svh bg-background text-foreground'>
      <header className='mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6'>
        <Link to='/' aria-label='Texivora home'>
          <Brand />
        </Link>
        <nav
          aria-label='Account navigation'
          className='flex items-center gap-2'
        >
          <Button variant='ghost' asChild>
            <a href={studioLink('/login')}>Sign in</a>
          </Button>
          <Button asChild>
            <a href={studioLink('/')}>
              Open Studio <ArrowRight />
            </a>
          </Button>
        </nav>
      </header>
      <main>
        <section className='mx-auto grid max-w-6xl gap-12 px-6 py-20 md:grid-cols-[1.3fr_1fr] md:items-center md:py-28'>
          <div className='space-y-7'>
            <Badge variant='secondary'>
              A clearer home for your applications
            </Badge>
            <h1 className='max-w-3xl text-5xl font-semibold tracking-tight sm:text-6xl'>
              Your applications.
              <br />
              One connected workspace.
            </h1>
            <p className='max-w-xl text-lg leading-relaxed text-muted-foreground'>
              Bring your application links, workspaces and client access
              together. Texivora gives you one place to keep the work organized
              and share just what each client needs.
            </p>
            <div className='flex flex-wrap gap-3'>
              <Button size='lg' asChild>
                <a href={studioLink('/login')}>
                  Sign in <ArrowRight />
                </a>
              </Button>
              <Button size='lg' variant='outline' asChild>
                <a href={studioLink('/')}>Go to Studio</a>
              </Button>
            </div>
            <p className='text-sm text-muted-foreground'>
              Early alpha · Built around focused, application-level access.
            </p>
          </div>
          <Card className='gap-0 overflow-hidden border-primary/15 py-0 shadow-xl shadow-primary/5'>
            <CardHeader className='border-b bg-primary text-primary-foreground'>
              <div className='flex items-center justify-between gap-4'>
                <Brand />
                <Badge variant='secondary'>Studio</Badge>
              </div>
            </CardHeader>
            <CardContent className='space-y-6 p-7'>
              <div className='flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground'>
                <Boxes aria-hidden='true' />
              </div>
              <div className='space-y-2'>
                <h2 className='text-2xl font-semibold'>
                  Everything in its place.
                </h2>
                <p className='leading-relaxed text-muted-foreground'>
                  Organize by workspace. Register your applications. Give
                  clients a focused view of the application you share with them.
                </p>
              </div>
              <div className='flex items-center gap-2 border-t pt-5 text-sm'>
                <ShieldCheck
                  className='size-4 text-primary'
                  aria-hidden='true'
                />
                Scoped access, from the start.
              </div>
            </CardContent>
          </Card>
        </section>
        <section
          aria-labelledby='features-heading'
          className='border-y bg-muted/40'
        >
          <div className='mx-auto max-w-6xl space-y-8 px-6 py-16'>
            <h2
              id='features-heading'
              className='text-3xl font-semibold tracking-tight'
            >
              Less searching. More clarity.
            </h2>
            <div className='grid gap-5 md:grid-cols-3'>
              <Card>
                <CardHeader>
                  <Boxes className='mb-3 text-primary' aria-hidden='true' />
                  <CardTitle>One organized view</CardTitle>
                </CardHeader>
                <CardContent className='leading-relaxed text-muted-foreground'>
                  Group applications into workspaces and keep their names,
                  descriptions and links up to date.
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <ExternalLink
                    className='mb-3 text-primary'
                    aria-hidden='true'
                  />
                  <CardTitle>Keep your tools connected</CardTitle>
                </CardHeader>
                <CardContent className='leading-relaxed text-muted-foreground'>
                  Register the applications you already use and open them
                  directly from your dashboard.
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <ShieldCheck
                    className='mb-3 text-primary'
                    aria-hidden='true'
                  />
                  <CardTitle>Share with intention</CardTitle>
                </CardHeader>
                <CardContent className='leading-relaxed text-muted-foreground'>
                  Invite a client to a specific application and revoke access
                  when the work changes.
                </CardContent>
              </Card>
            </div>
          </div>
        </section>
      </main>
      <footer className='mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground'>
        <span>Texivora · A place for your applications.</span>
        <Button variant='link' asChild>
          <a href={studioLink('/')}>
            Open Studio <ArrowRight />
          </a>
        </Button>
      </footer>
    </div>
  );
}
