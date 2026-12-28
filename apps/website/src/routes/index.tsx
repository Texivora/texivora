import { createFileRoute, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Brand } from '@texivora/ui/components/brand';
import { Button } from '@texivora/ui/components/button';
import {
  SiteHeader,
  SiteHeaderNavigation,
} from '@texivora/ui/components/site-header';
import {
  Component,
  Download,
  Files,
  MonitorSmartphone,
  MousePointerClick,
  Smile,
} from 'lucide-react';
import editorImage from '../assets/editor.webp';
import { contactEmail, requestAccessLink } from '../lib/contact';
import { studioLink } from '../lib/studio';
import { BuildDemo } from './-components/build-demo/section';
import {
  Feature,
  FeatureDescription,
  FeatureTitle,
} from './-components/feature';

export const Route = createFileRoute('/')({ component: LandingPage });

function LandingPage() {
  return (
    <div className='min-h-svh bg-background text-foreground'>
      <SiteHeader>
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
        <section className='mx-auto max-w-6xl px-6 pt-14 md:pt-20'>
          <div className='mx-auto flex max-w-3xl flex-col items-center gap-6 text-center'>
            <h1 className='text-4xl font-semibold tracking-tight text-balance sm:text-6xl'>
              Design your site and publish it from one place.
            </h1>
            <p className='max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground'>
              Texivora is a visual site builder with a content database built
              in. Draw your pages, fill them with your own content and put them
              online.
            </p>
            <div className='flex flex-wrap justify-center gap-3'>
              <Button size='lg' asChild>
                <a href={requestAccessLink}>Request access</a>
              </Button>
              <Button size='lg' variant='outline' asChild>
                <a href='#how-it-works'>See how it works</a>
              </Button>
            </div>
            <p className='text-sm text-muted-foreground'>
              Early alpha, by invitation.
            </p>
          </div>
          <div className='mt-14 overflow-hidden rounded-t-3xl bg-primary px-4 pt-4 sm:px-10 sm:pt-10'>
            <img
              src={editorImage}
              width={2400}
              height={1500}
              fetchPriority='high'
              alt='The Texivora editor with a pottery studio’s home page open: its layers on the left, the page in the middle and the settings of the selected headline on the right.'
              className='aspect-[4/3] w-full rounded-t-xl object-cover object-[52%_50%] sm:aspect-auto'
            />
          </div>
        </section>
        <BuildDemo />
        <section aria-labelledby='features-heading' className='border-t'>
          <div className='mx-auto max-w-6xl space-y-12 px-6 py-20 md:py-28'>
            <h2
              id='features-heading'
              className='max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-4xl'
            >
              What you can build with today
            </h2>
            <dl className='grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3'>
              <Feature>
                <FeatureTitle>
                  <MonitorSmartphone aria-hidden='true' />
                  Every screen size
                </FeatureTitle>
                <FeatureDescription>
                  Pages adapt to tablets and phones on their own, and you can
                  change any size by hand.
                </FeatureDescription>
              </Feature>
              <Feature>
                <FeatureTitle>
                  <Component aria-hidden='true' />
                  Reusable components
                </FeatureTitle>
                <FeatureDescription>
                  Turn a design into a component, use it across pages and give
                  each copy its own text and images.
                </FeatureDescription>
              </Feature>
              <Feature>
                <FeatureTitle>
                  <Files aria-hidden='true' />A page for each item
                </FeatureTitle>
                <FeatureDescription>
                  Design one page for a collection and publish it for every item
                  in it, each at its own address.
                </FeatureDescription>
              </Feature>
              <Feature>
                <FeatureTitle>
                  <MousePointerClick aria-hidden='true' />
                  Hover and sticky designs
                </FeatureTitle>
                <FeatureDescription>
                  Change how an element looks under the pointer, or keep it in
                  view while the page scrolls.
                </FeatureDescription>
              </Feature>
              <Feature>
                <FeatureTitle>
                  <Smile aria-hidden='true' />
                  Icon packs
                </FeatureTitle>
                <FeatureDescription>
                  Install any of hundreds of open icon packs or upload your own,
                  then search and place their icons.
                </FeatureDescription>
              </Feature>
              <Feature>
                <FeatureTitle>
                  <Download aria-hidden='true' />
                  Yours to take away
                </FeatureTitle>
                <FeatureDescription>
                  Export your theme, and download any release of your site as
                  plain files.
                </FeatureDescription>
              </Feature>
            </dl>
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
                <FeatureTitle>Your own AI agent</FeatureTitle>
                <FeatureDescription>
                  Connect the agent you already use and let it edit themes, then
                  build pages. It stays optional.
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
