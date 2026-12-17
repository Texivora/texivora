import { cn } from '@texivora/ui/lib/utils';
import {
  type HTMLMotionProps,
  motion,
  useReducedMotion,
  type Variants,
} from 'motion/react';

const poof: Variants = {
  initial: { opacity: 0, scale: 0.65, filter: 'blur(8px)' },
  visible: {
    opacity: 1,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      duration: 0.22,
      scale: { type: 'spring', bounce: 0.35, duration: 0.32 },
    },
  },
  removed: {
    opacity: 0,
    scale: 1.12,
    filter: 'blur(10px)',
    transition: { duration: 0.22 },
  },
};
const still: Variants = {
  visible: {
    opacity: 1,
    scale: 1,
    filter: 'none',
    transition: { duration: 0 },
  },
  removed: {
    opacity: 0,
    scale: 1,
    filter: 'none',
    transition: { duration: 0 },
  },
};

/** A node's enter/exit effect, independent of the graph's position animation. */
export function QueryNodeFrame({
  exiting = false,
  className,
  ...props
}: HTMLMotionProps<'div'> & { exiting?: boolean }) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.div
      {...props}
      data-query-node-exiting={exiting ? '' : undefined}
      aria-hidden={exiting || undefined}
      inert={exiting}
      initial={reducedMotion ? false : 'initial'}
      animate={exiting ? 'removed' : 'visible'}
      variants={reducedMotion ? still : poof}
      className={cn('h-full w-full origin-center', className)}
    />
  );
}
