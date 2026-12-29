import { motion } from 'motion/react';
import type { RefObject } from 'react';

/**
 * Stands at the end of a list, to load more just before someone scrolls to it.
 * It tells once, so it needs a new key each time the list grows.
 */
export function ListEnd({
  scroller,
  margin,
  onReach,
}: {
  scroller: RefObject<HTMLElement | null>;
  /** How far before the end, such as 600px. */
  margin: string;
  onReach: () => void;
}) {
  return (
    <motion.div
      viewport={{ root: scroller, margin }}
      onViewportEnter={onReach}
      className='h-px'
    />
  );
}
