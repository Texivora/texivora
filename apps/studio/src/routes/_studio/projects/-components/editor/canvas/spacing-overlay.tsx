import {
  type PageDocument,
  type PageNode,
  type ProjectTheme,
  paddingValue,
} from '@texivora/kernel';
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { flowingBoxes, stackFrame } from './drag';
import { gapAreas } from './geometry';
import { useCanvasTheme } from './theme';

type Stack = Extract<PageNode, { type: 'rectangle' }>;
type PaddingBand = { side: string; size: number; style: CSSProperties };

const shade = 'pointer-events-none absolute bg-pink-500/20';

/** The padding bands along a stack's edges, in its own pixels. */
function paddingBands(stack: Stack, theme: ProjectTheme | undefined) {
  const { top, right, bottom, left } = paddingValue(
    stack.layout.padding,
    theme,
  );
  const bands: PaddingBand[] = [
    {
      side: 'top',
      size: top,
      style: { left: 0, right: 0, top: 0, height: top },
    },
    {
      side: 'bottom',
      size: bottom,
      style: { left: 0, right: 0, bottom: 0, height: bottom },
    },
    { side: 'left', size: left, style: { left: 0, top, bottom, width: left } },
    {
      side: 'right',
      size: right,
      style: { right: 0, top, bottom, width: right },
    },
  ];

  return bands.filter((band) => band.size > 0);
}

/**
 * Shades a selected stack's padding and the gaps between its children while
 * the pointer is over it. Rendered inside the stack's children container,
 * which it measures.
 */
export function SpacingOverlay({
  node,
  model,
}: {
  node: Stack;
  model: PageDocument;
}) {
  const { theme } = useCanvasTheme();
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [gaps, setGaps] = useState<CSSProperties[]>([]);

  useLayoutEffect(() => {
    const container = ref.current?.parentElement;

    if (!container) {
      return;
    }

    function enter() {
      setHovered(true);
    }

    function leave() {
      setHovered(false);
    }

    container.addEventListener('pointerenter', enter);
    container.addEventListener('pointerleave', leave);

    return () => {
      container.removeEventListener('pointerenter', enter);
      container.removeEventListener('pointerleave', leave);
    };
  }, []);

  // Measured again whenever the page changes under the pointer.
  useLayoutEffect(() => {
    const container = ref.current?.parentElement;

    if (!hovered || !container) {
      return;
    }

    const { bounds, scale, content } = stackFrame(container, node);
    const direction =
      node.layout.direction === 'horizontal' ? 'horizontal' : 'vertical';
    const boxes = flowingBoxes(container, model, node.id, []);
    setGaps(
      gapAreas(direction, boxes, content).map((area) => ({
        left: (area.left - bounds.left) / scale,
        top: (area.top - bounds.top) / scale,
        width: area.width / scale,
        height: area.height / scale,
      })),
    );
  }, [hovered, model, node]);

  return (
    <div
      ref={ref}
      data-spacing-overlay
      hidden={!hovered}
      // Out of the stack's flow, so it takes no place and no gap.
      className='pointer-events-none absolute inset-0'
    >
      {paddingBands(node, theme).map((band) => (
        <div
          key={band.side}
          data-spacing='padding'
          className={shade}
          style={band.style}
        />
      ))}
      {gaps.map((style) => (
        <div
          key={`${style.left}-${style.top}`}
          data-spacing='gap'
          className={shade}
          style={style}
        />
      ))}
    </div>
  );
}
