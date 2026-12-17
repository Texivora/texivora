import type { Node } from '@xyflow/react';
import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

/** Move nodes, bounds and attached edges together toward one stable layout. */
export function useAnimatedQueryNodes<T extends Node>(target: T[]) {
  const [nodes, setNodes] = useState(target);
  const current = useRef(target);
  const reducedMotion = useReducedMotion();
  const geometry = JSON.stringify(
    target.map((node) => [
      node.id,
      node.position.x,
      node.position.y,
      node.width,
      node.height,
    ]),
  );

  useEffect(() => {
    const starts = new Map(current.current.map((node) => [node.id, node]));
    const ids = new Set(target.map((node) => node.id));
    const leaving = current.current.filter((node) => !ids.has(node.id));
    const changed =
      leaving.length > 0 ||
      target.some((node) => {
        const start = starts.get(node.id);

        return (
          start &&
          (start.position.x !== node.position.x ||
            start.position.y !== node.position.y ||
            start.width !== node.width ||
            start.height !== node.height)
        );
      });

    function show(progress: number) {
      const next = target.map((node) => {
        const from = starts.get(node.id) ?? node;
        const width =
          (from.width ?? 0) +
          ((node.width ?? 0) - (from.width ?? 0)) * progress;
        const height =
          (from.height ?? 0) +
          ((node.height ?? 0) - (from.height ?? 0)) * progress;

        return {
          ...node,
          position: {
            x: from.position.x + (node.position.x - from.position.x) * progress,
            y: from.position.y + (node.position.y - from.position.y) * progress,
          },
          width,
          height,
          style: { ...node.style, width, height },
        };
      });
      // Retain inert deleted nodes long enough for their exit effect.
      const shown =
        progress < 1
          ? [
              ...next,
              ...leaving.map((node) => ({
                ...node,
                data: { ...node.data, exiting: true },
                selectable: false,
                focusable: false,
              })),
            ]
          : next;
      current.current = shown;
      setNodes(shown);
    }

    if (!changed || reducedMotion) {
      show(1);

      return;
    }

    const animation = animate(0, 1, {
      duration: 0.28,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: show,
      onComplete: () => show(1),
    });

    return () => animation.stop();
  }, [geometry, reducedMotion]);

  return nodes;
}
