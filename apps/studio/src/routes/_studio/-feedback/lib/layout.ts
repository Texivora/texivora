import { findAnnotatedElements } from './selector';
import type { FeedbackAnnotation, PageLayout } from './types';

/**
 * Records each annotated element's box relative to `document.body`, which is
 * what the page screenshot captures, so pins can be drawn onto the image later.
 */
export function measurePageLayout(
  annotations: FeedbackAnnotation[],
): PageLayout {
  const body = document.body.getBoundingClientRect();
  const rects: PageLayout['rects'] = {};

  for (const annotation of annotations) {
    const boxes = findAnnotatedElements(annotation.selector).map((element) => {
      const rect = element.getBoundingClientRect();

      return {
        x: rect.left - body.left,
        y: rect.top - body.top,
        width: rect.width,
        height: rect.height,
      };
    });

    if (boxes.length > 0) {
      rects[annotation.id] = boxes;
    }
  }

  return {
    width: document.body.scrollWidth,
    height: document.body.scrollHeight,
    rects,
  };
}
