import { useHotkey } from '@tanstack/react-hotkeys';
import { useEffect, useLayoutEffect, useState } from 'react';
import { AnnotationEditor } from './annotation-editor';
import { AnnotationPin } from './annotation-pin';
import { useFeedback } from './context';
import {
  describeElement,
  findAnnotatedElement,
  getElementSelector,
  isFeedbackElement,
} from './lib/selector';
import type { AnnotationDraft, FeedbackAnnotation } from './lib/types';

const NO_ANNOTATIONS: FeedbackAnnotation[] = [];
const EDITOR_WIDTH = 320;
const EDGE_GAP = 8;

/**
 * Element annotation mode: hover outline, click-to-annotate (with page clicks and
 * link navigation swallowed), numbered pins, and the inline editor.
 */
export function FeedbackAnnotations() {
  const {
    pathname,
    pages,
    annotating,
    setAnnotating,
    panelOpen,
    annotationEditor: draft,
    setAnnotationEditor: setDraft,
  } = useFeedback();
  const [hoverTarget, setHoverTarget] = useState<Element | null>(null);
  const [pinPositions, setPinPositions] = useState<
    Record<string, { top: number; left: number }>
  >({});
  const annotations = pages[pathname]?.annotations ?? NO_ANNOTATIONS;
  const pinsVisible = annotating || panelOpen;
  const activeDraft = draft?.path === pathname ? draft : null;
  const hoverRect = annotating
    ? hoverTarget?.getBoundingClientRect()
    : undefined;

  useEffect(() => {
    if (!annotating) {
      return;
    }

    function handlePointerMove(event: PointerEvent) {
      const target = event.target;

      setHoverTarget(
        target instanceof Element && !isFeedbackElement(target) ? target : null,
      );
    }

    function handleClick(event: MouseEvent) {
      const target = event.target;

      if (!(target instanceof Element) || isFeedbackElement(target)) {
        return;
      }

      // Capture phase on window runs before React and the browser's link handling.
      event.preventDefault();
      event.stopPropagation();
      setHoverTarget(null);
      setDraft(createDraft(target, window.location.pathname));
    }

    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('click', handleClick, true);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('click', handleClick, true);
      setHoverTarget(null);
    };
  }, [annotating, setDraft]);

  useLayoutEffect(() => {
    if (!pinsVisible) {
      return;
    }

    function measure() {
      setPinPositions(measurePins(annotations));
    }

    measure();
    window.addEventListener('resize', measure);
    // Capture also sees scrolling inside the settings pages.
    window.addEventListener('scroll', measure, true);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);

    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      observer.disconnect();
    };
  }, [pinsVisible, annotations]);

  useHotkey(
    'Escape',
    () => {
      if (activeDraft) {
        setDraft(null);
      } else {
        setAnnotating(false);
      }
    },
    { enabled: annotating || activeDraft !== null, ignoreInputs: false },
  );

  return (
    <>
      {annotating ? (
        <style>
          {
            'body *:not([data-feedback-ui], [data-feedback-ui] *) { cursor: crosshair !important; }'
          }
        </style>
      ) : null}

      {hoverRect ? (
        <div
          data-feedback-ui
          aria-hidden
          className='pointer-events-none fixed z-85 rounded-sm bg-orange-400/10 outline-2 outline-orange-400 outline-dashed'
          style={{
            top: hoverRect.top,
            left: hoverRect.left,
            width: hoverRect.width,
            height: hoverRect.height,
          }}
        />
      ) : null}

      {pinsVisible
        ? annotations.map((annotation, index) => {
            const position = pinPositions[annotation.id];

            if (!position) {
              return null;
            }

            return (
              <AnnotationPin
                key={annotation.id}
                number={index + 1}
                title={annotation.note}
                active={activeDraft?.annotationId === annotation.id}
                style={{ top: position.top, left: position.left }}
                onClick={() =>
                  setDraft(createDraftFromAnnotation(annotation, pathname))
                }
              />
            );
          })
        : null}

      {activeDraft ? (
        <AnnotationEditor
          key={activeDraft.annotationId ?? activeDraft.selector}
          draft={activeDraft}
          onClose={() => setDraft(null)}
        />
      ) : null}
    </>
  );
}

function measurePins(annotations: FeedbackAnnotation[]) {
  const positions: Record<string, { top: number; left: number }> = {};

  for (const annotation of annotations) {
    const element = findAnnotatedElement(annotation.selector);

    if (!element) {
      continue;
    }

    const rect = element.getBoundingClientRect();
    positions[annotation.id] = {
      top: Math.max(rect.top + window.scrollY, 12),
      left: Math.max(rect.left + window.scrollX, 12),
    };
  }

  return positions;
}

function getEditorAnchor(element: Element | null) {
  const rect = element?.getBoundingClientRect();
  const top =
    (rect ? rect.bottom : window.innerHeight / 3) + window.scrollY + EDGE_GAP;
  const maxLeft = window.scrollX + window.innerWidth - EDITOR_WIDTH - EDGE_GAP;
  const left = Math.max(
    window.scrollX + EDGE_GAP,
    Math.min((rect?.left ?? 0) + window.scrollX, maxLeft),
  );

  return { top, left };
}

function createDraft(element: Element, path: string): AnnotationDraft {
  return {
    path,
    annotationId: null,
    selector: getElementSelector(element),
    label: describeElement(element),
    note: '',
    createdAt: null,
    ...getEditorAnchor(element),
  };
}

function createDraftFromAnnotation(
  annotation: FeedbackAnnotation,
  path: string,
): AnnotationDraft {
  return {
    path,
    annotationId: annotation.id,
    selector: annotation.selector,
    label: annotation.label,
    note: annotation.note,
    createdAt: annotation.createdAt,
    ...getEditorAnchor(findAnnotatedElement(annotation.selector)),
  };
}
