import { createFileRoute, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Brand } from '@texivora/ui/components/brand';
import { Button } from '@texivora/ui/components/button';
import {
  SiteHeader,
  SiteHeaderNavigation,
} from '@texivora/ui/components/site-header';
import { contactEmail, requestAccessLink } from '../lib/contact';
import { studioLink } from '../lib/studio';
import {
  Feature,
  FeatureDescription,
  FeatureTitle,
} from './-components/feature';
import { Features } from './-components/features';
import { Showcase } from './-components/showcase/section';

export const Route = createFileRoute('/')({ component: LandingPage });

function LandingPage() {
  return (
    <div className='min-h-svh bg-background text-foreground'>
      <SiteHeader className='max-w-[96rem] lg:px-10'>
        <Link to='/' aria-label='Texivora home'>
          <Brand />
        </Link>
        <SiteHeaderNavigation>
          <Button variant='ghost' asChild>
            <a href={studioLink('/login')}>Sign in</a>
          </Button>
          <Button asChild>
            <a href={requestAccessLink}>Request access</a>
          </Button>
        </SiteHeaderNavigation>
      </SiteHeader>
      <main>
        <Showcase />
        <section aria-labelledby='features-heading' className='border-t'>
          <div className='mx-auto max-w-6xl space-y-12 px-6 py-20 md:py-28'>
            <h2
              id='features-heading'
              className='max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl'
            >
              What you can build with today
            </h2>
            <Features />
          </div>
        </section>
        <section aria-labelledby='next-heading' className='border-t bg-card'>
          <div className='mx-auto grid max-w-6xl gap-10 px-6 py-20 md:grid-cols-[1fr_1.6fr] md:py-28'>
            <div className='space-y-4'>
              <h2
                id='next-heading'
                className='text-3xl font-semibold tracking-tight sm:text-4xl'
              >
                Coming next
              </h2>
              <Badge variant='secondary'>Not available yet</Badge>
            </div>
            <dl className='divide-y border-y'>
              <Feature className='py-6'>
                <FeatureTitle>Your own domain</FeatureTitle>
                <FeatureDescription>
                  Serve your site on an address you already own.
                </FeatureDescription>
              </Feature>
              <Feature className='py-6'>
                <FeatureTitle>Forms</FeatureTitle>
                <FeatureDescription>
                  Collect messages and sign-ups from your published site.
                </FeatureDescription>
              </Feature>
            </dl>
          </div>
        </section>
        <section
          aria-labelledby='access-heading'
          className='bg-primary text-primary-foreground'
        >
          <div className='mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-20 md:py-28'>
            <h2
              id='access-heading'
              className='max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl'
            >
              Tell us what you want to build
            </h2>
            <p className='max-w-xl text-lg leading-relaxed text-primary-foreground/80'>
              Texivora is in early alpha and accounts are by invitation. Send a
              few lines about your site to{' '}
              <span className='whitespace-nowrap'>{contactEmail}</span>.
            </p>
            <Button
              size='lg'
              className='bg-brand-orange text-brand-ink hover:bg-brand-orange/90'
              asChild
            >
              <a href={requestAccessLink}>Request access</a>
            </Button>
          </div>
        </section>
      </main>
      <footer className='mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-muted-foreground'>
        <Brand />
        <Button variant='link' asChild>
          <a href={studioLink('/login')}>Sign in</a>
        </Button>
      </footer>
    </div>
  );
}
