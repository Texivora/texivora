import type { MotionValue } from 'motion/react';

/** The product before its first step: a finished site. */
export const heroStep = -1;

/** How far each part of the product has played, from 0 to 1. */
export type StageProgress = Record<
  | 'design'
  | 'theme'
  | 'content'
  /** Moves the page up, so that its cards are in view. */
  | 'lift'
  | 'publish',
  MotionValue<number> | number
>;

/** Everything up to a step, for a picture of its result. */
export function playedUntil(step: number): StageProgress {
  const isHero = step === heroStep;

  function hasPlayed(index: number) {
    return isHero || step >= index ? 1 : 0;
  }

  return {
    design: 1,
    theme: hasPlayed(1),
    content: hasPlayed(2),
    lift: step === 2 ? 1 : 0,
    publish: step === 3 ? 1 : 0,
  };
}
