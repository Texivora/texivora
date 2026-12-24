import { cn } from '@texivora/ui/lib/utils';
import {
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { DemoStage } from './stage';
import { stepEnd, steps } from './steps';

/**
 * How it works, played by scrolling: the stage stays in view while a tall
 * track passes, and builds a small site. With reduced motion nothing follows
 * the scroll, and choosing a step shows its result.
 */
export function BuildDemo() {
  const track = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const reducedMotion = useReducedMotion();
  const progress = useMotionValue(0);
  const { scrollYProgress } = useScroll({
    target: track,
    offset: ['start start', 'end end'],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 40,
    restDelta: 0.0005,
  });

  function play(value: number) {
    progress.set(value);
    setStep(
      Math.max(0, Math.min(steps.length - 1, Math.floor(value * steps.length))),
    );
  }

  useMotionValueEvent(smoothProgress, 'change', (value) => {
    if (!reducedMotion) {
      play(value);
    }
  });

  useEffect(() => {
    if (reducedMotion) {
      play(stepEnd(0));
    }
  }, [reducedMotion]);

  function goTo(index: number) {
    if (reducedMotion) {
      play(stepEnd(index));

      return;
    }

    const bounds = track.current?.getBoundingClientRect();

    if (bounds) {
      window.scrollTo({
        top:
          window.scrollY +
          bounds.top +
          stepEnd(index) * (bounds.height - window.innerHeight),
        behavior: 'smooth',
      });
    }
  }

  return (
    <section
      id='how-it-works'
      aria-labelledby='how-it-works-heading'
      className='border-t bg-card'
    >
      <div ref={track} className='h-[560svh] motion-reduce:h-auto'>
        <div className='sticky top-0 mx-auto flex h-svh max-w-7xl flex-col gap-4 px-4 py-5 motion-reduce:static motion-reduce:h-auto sm:px-6 lg:grid lg:grid-cols-[1fr_2fr] lg:items-center lg:gap-12 lg:py-10'>
          <div className='space-y-3 lg:space-y-8'>
            <h2
              id='how-it-works-heading'
              className='text-xl font-semibold tracking-tight text-balance lg:text-4xl'
            >
              From an empty page to a live site
            </h2>
            <ol className='flex flex-col lg:gap-1'>
              {steps.map((item, index) => (
                <li
                  key={item.title}
                  aria-current={index === step ? 'step' : undefined}
                  className={cn(
                    'border-l-2 pl-4 transition-colors duration-300',
                    index === step
                      ? 'border-brand-orange'
                      : 'border-border motion-safe:max-lg:hidden',
                  )}
                >
                  <h3>
                    <button
                      type='button'
                      onClick={() => goTo(index)}
                      className={cn(
                        'rounded-sm py-1.5 text-left text-lg font-semibold transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
                        index !== step && 'text-muted-foreground',
                      )}
                    >
                      {item.title}
                    </button>
                  </h3>
                  <div
                    className={cn(
                      'grid transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none',
                      index === step
                        ? 'grid-rows-[1fr]'
                        : 'grid-rows-[0fr] opacity-0',
                    )}
                  >
                    <div className='space-y-2 overflow-hidden text-sm leading-relaxed text-pretty lg:text-base'>
                      <p className='text-muted-foreground'>
                        {item.description}
                      </p>
                      {'hint' in item && (
                        <p className='pb-2 font-medium'>{item.hint}</p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <DemoStage
            progress={progress}
            step={step}
            className='min-h-0 flex-1 motion-reduce:max-lg:h-[36rem] motion-reduce:max-lg:flex-none lg:h-[min(44rem,82svh)] lg:flex-none'
          />
        </div>
      </div>
    </section>
  );
}
