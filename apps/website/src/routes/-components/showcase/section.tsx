import { Button } from '@texivora/ui/components/button';
import {
  type MotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { type RefObject, useRef, useState } from 'react';
import { requestAccessLink } from '../../../lib/contact';
import { Chapter, ChapterPicture, ChapterText } from './chapter';
import { potteryClasses } from './classes';
import { heroStep, playedUntil } from './progress';
import { ProductStage, type Sample } from './stage';
import { steps } from './steps';

/** How far a chapter came: from its top at the middle until it is centered. */
function useArrival(chapter: RefObject<HTMLElement | null>) {
  const { scrollYProgress } = useScroll({
    target: chapter,
    offset: ['start center', 'center center'],
  });

  return useSmooth(scrollYProgress);
}

function useSmooth(progress: MotionValue<number>) {
  return useSpring(progress, {
    stiffness: 220,
    damping: 40,
    restDelta: 0.0005,
  });
}

/**
 * What Texivora does, beside a working model of it. The model stays in view
 * while the text scrolls past, and plays what the text says. On a small screen,
 * or with reduced motion, each text has the result of its own part instead.
 */
export function Showcase() {
  const hero = useRef<HTMLElement>(null);
  const design = useRef<HTMLElement>(null);
  const theme = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);
  const publish = useRef<HTMLElement>(null);
  const chapters = [design, theme, content, publish];
  const [step, setStep] = useState(heroStep);
  const [sample, setSample] = useState<Sample>({
    look: 'kiln',
    classes: potteryClasses,
  });
  const { scrollYProgress: leaving } = useScroll({
    target: hero,
    offset: ['end end', 'end 0.6'],
  });
  const cleared = useSmooth(leaving);
  const designed = useArrival(design);
  const themed = useArrival(theme);
  const filled = useArrival(content);
  const published = useArrival(publish);
  // It opens with the finished site, which the first scroll clears.
  const progress = {
    design: useTransform(() => Math.max(1 - cleared.get(), designed.get())),
    theme: useTransform(() => Math.max(1 - cleared.get(), themed.get())),
    content: useTransform(() => Math.max(1 - cleared.get(), filled.get())),
    lift: filled,
    publish: published,
  };

  function follow() {
    const arrived = [designed, themed, filled, published].filter(
      (value) => value.get() > 0.001,
    );
    setStep(arrived.length - 1);
  }

  useMotionValueEvent(designed, 'change', follow);
  useMotionValueEvent(themed, 'change', follow);
  useMotionValueEvent(filled, 'change', follow);
  useMotionValueEvent(published, 'change', follow);

  function goTo(index: number) {
    chapters[index]?.current?.scrollIntoView({ block: 'center' });
  }

  return (
    <div className='mx-auto grid max-w-[96rem] follows:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'>
      <div className='follows:pb-[15svh]'>
        <Chapter
          ref={hero}
          aria-labelledby='hero-heading'
          className='follows:min-h-[calc(100svh-5.5rem)]'
        >
          <ChapterText className='space-y-6'>
            <h1
              id='hero-heading'
              className='text-4xl font-semibold tracking-tight text-balance sm:text-5xl xl:text-6xl'
            >
              Design your site and publish it from one place.
            </h1>
            <p className='max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground'>
              Texivora is a visual site builder with a content database built
              in. Draw your pages, fill them with your own content and put them
              online.
            </p>
            <div className='flex flex-wrap gap-3'>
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
          </ChapterText>
          <ChapterPicture>
            <ProductStage
              step={heroStep}
              progress={playedUntil(heroStep)}
              sample={sample}
              onSampleChange={setSample}
              onStepChange={goTo}
            />
          </ChapterPicture>
        </Chapter>
        <div id='how-it-works'>
          {steps.map((item, index) => (
            <Chapter
              key={item.id}
              ref={chapters[index]}
              aria-labelledby={`${item.id}-heading`}
              className='follows:min-h-[130svh]'
            >
              <ChapterText className='space-y-4'>
                <h2
                  id={`${item.id}-heading`}
                  className='text-3xl font-semibold tracking-tight text-balance sm:text-4xl'
                >
                  {item.title}
                </h2>
                <p className='max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground'>
                  {item.description}
                </p>
                {'hint' in item && <p className='font-medium'>{item.hint}</p>}
              </ChapterText>
              <ChapterPicture>
                <ProductStage
                  step={index}
                  progress={playedUntil(index)}
                  sample={sample}
                  onSampleChange={setSample}
                  onStepChange={goTo}
                />
              </ChapterPicture>
            </Chapter>
          ))}
        </div>
      </div>
      <div className='hidden follows:block'>
        <div className='sticky top-11 flex h-[calc(100svh-5.5rem)] items-center rounded-l-3xl bg-primary p-6 xl:p-10 min-[96rem]:rounded-3xl'>
          <ProductStage
            step={step}
            progress={progress}
            sample={sample}
            onSampleChange={setSample}
            onStepChange={goTo}
            className='h-full max-h-[46rem]'
          />
        </div>
      </div>
    </div>
  );
}
