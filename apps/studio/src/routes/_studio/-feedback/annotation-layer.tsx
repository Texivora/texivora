import {
  resolveModifier,
  useHotkey,
  useKeyHold,
} from '@tanstack/react-hotkeys';
import { useEffect, useEffectEvent, useState } from 'react';
import { AnnotationEditor } from './annotation-editor';
import { AnnotationPin } from './annotation-pin';
import { AnnotationToolbar } from './annotation-toolbar';
import { useFeedback } from './context';
import { ElementOutline } from './element-outline';
import { getAnnotationDraftKey } from './lib/drafts';
import {
  describeElements,
  findAnnotatedElements,
  getElementsSelector,
  isFeedbackElement,
} from './lib/selector';
import type {
  AnnotationDraft,
  FeedbackAnnotation,
  FeedbackAnnotationDraft,
} from './lib/types';
import { useLayoutChanges } from './use-layout-changes';

const NO_ANNOTATIONS: FeedbackAnnotation[] = [];
const EDITOR_WIDTH = 320;
/** Room kept below the editor's top edge, so it never opens off screen. */
const EDITOR_HEIGHT = 240;
const EDGE_GAP = 8;
/** Keeps the combined label within the report limit. */
const MAX_SELECTED = 20;
const PAGE_SELECTOR = 'body';

/**
 * Annotation mode: toolbar, outlines, click-to-annotate (with page clicks and link
 * navigation swallowed), numbered pins, and the inline editor.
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
    drafts,
    updateDraft,
    discardDraft,
  } = useFeedback();
  const [hoverTarget, setHoverTarget] = useState<Element | null>(null);
  const [selected, setSelected] = useState<Element[]>([]);
  const annotations = pages[pathname]?.annotations ?? NO_ANNOTATIONS;
  const pinsVisible = annotating || panelOpen;
  const activeDraft = draft?.path === pathname ? draft : null;
  // Control, or Command on a Mac.
  const isAddKeyHeld = useKeyHold(resolveModifier('Mod'));
  const hasDraft = activeDraft !== null;
  const outlined = activeDraft
    ? findAnnotatedElements(activeDraft.selector)
    : selected.filter((element) => element.isConnected);

  useLayoutChanges(pinsVisible || hasDraft);

  /** Adds an element to the open note, or takes it out, keeping what was typed. */
  function changeNoteElements(current: AnnotationDraft, target: Element) {
    const elements = toggleElement(
      findAnnotatedElements(current.selector),
      target,
    );

    if (elements.length === 0) {
      return;
    }

    const next = {
      ...current,
      selector: getElementsSelector(elements),
      label: describeElements(elements),
    };
    const key = getAnnotationDraftKey(
      current.path,
      current.annotationId,
      current.selector,
    );
    const typed = drafts[key];
    const saved = annotations.find((item) => item.id === current.annotationId);

    if (typed || saved) {
      updateDraft({
        kind: 'annotation',
        path: current.path,
        annotationId: current.annotationId,
        createdAt: current.createdAt,
        text: typed?.text ?? current.note,
        images: typed?.images ?? saved?.images,
        selector: next.selector,
        label: next.label,
      });
    }

    // A new note's draft is stored under its elements, so the old entry goes.
    if (typed && !saved) {
      discardDraft(key);
    }

    setDraft(next);
  }

  const selectElement = useEffectEvent((target: Element) => {
    if (!isAddKeyHeld) {
      setSelected([]);
      setDraft(createDraft([target], pathname));
    } else if (activeDraft && activeDraft.selector !== PAGE_SELECTOR) {
      changeNoteElements(activeDraft, target);
    } else {
      setDraft(null);
      setSelected((current) => toggleElement(current, target));
    }
  });

  function openPin(annotation: FeedbackAnnotation) {
    const typed =
      drafts[
        getAnnotationDraftKey(pathname, annotation.id, annotation.selector)
      ];

    setSelected([]);
    setDraft(
      createDraftFromAnnotation(
        annotation,
        pathname,
        typed?.kind === 'annotation' ? typed : undefined,
      ),
    );
  }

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

    // Menus open when pressed, before the click.
    function handlePress(event: Event) {
      const target = event.target;

      if (target instanceof Element && !isFeedbackElement(target)) {
        event.preventDefault();
        event.stopPropagation();
      }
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

      selectElement(target);
    }

    window.addEventListener('pointermove', handlePointerMove, true);
    window.addEventListener('pointerdown', handlePress, true);
    window.addEventListener('mousedown', handlePress, true);
    window.addEventListener('click', handleClick, true);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove, true);
      window.removeEventListener('pointerdown', handlePress, true);
      window.removeEventListener('mousedown', handlePress, true);
      window.removeEventListener('click', handleClick, true);
      setHoverTarget(null);
    };
  }, [annotating]);

  // Elements belong to one page and one round of annotating.
  // biome-ignore lint/correctness/useExhaustiveDependencies: resets on change
  useEffect(() => {
    setSelected([]);
  }, [annotating, pathname]);

  useHotkey(
    'Escape',
    () => {
      if (activeDraft) {
        setDraft(null);
      } else if (selected.length > 0) {
        setSelected([]);
      } else {
        setAnnotating(false);
      }
    },
    {
      enabled: annotating || activeDraft !== null,
      ignoreInputs: false,
      // Hotkeys without a scope leave Escape to the dialog that has focus.
      scope: 'feedback',
    },
  );

  return (
    <>
      {annotating ? (
        <style>
          {
            'body *:not([data-feedback-ui], [data-feedback-ui] *, [data-radix-popper-content-wrapper] *) { cursor: crosshair !important; }'
          }
        </style>
      ) : null}

      {annotating ? (
        <AnnotationToolbar
          selectedCount={selected.length}
          noteOpen={hasDraft}
          pageSelected={activeDraft?.selector === PAGE_SELECTOR}
          onSelectElement={() => {
            setSelected([]);
            setDraft(null);
          }}
          onSelectPage={() => {
            setSelected([]);
            setDraft(createDraft([document.body], pathname));
          }}
          onAddNote={() => setDraft(createDraft(outlined, pathname))}
          onClose={() => setAnnotating(false)}
        />
      ) : null}

      {outlined.map((element, index) => (
        <ElementOutline key={index} element={element} selected />
      ))}
      {annotating && hoverTarget?.isConnected ? (
        <ElementOutline element={hoverTarget} />
      ) : null}

      {pinsVisible
        ? annotations.flatMap((annotation, index) =>
            findAnnotatedElements(annotation.selector).map((element, pin) => (
              <AnnotationPin
                key={`${annotation.id}-${pin}`}
                number={index + 1}
                title={annotation.note}
                active={activeDraft?.annotationId === annotation.id}
                style={getPinPosition(element)}
                onClick={() => openPin(annotation)}
              />
            )),
          )
        : null}

      {activeDraft ? (
        <AnnotationEditor
          key={activeDraft.editorKey}
          draft={activeDraft}
          onClose={() => {
            setDraft(null);
            setSelected([]);
          }}
        />
      ) : null}
    </>
  );
}

function toggleElement(elements: Element[], target: Element) {
  if (elements.includes(target)) {
    return elements.filter((element) => element !== target);
  }

  return elements.length < MAX_SELECTED ? [...elements, target] : elements;
}

function getPinPosition(element: Element) {
  const rect = element.getBoundingClientRect();

  return {
    top: Math.max(rect.top + window.scrollY, 12),
    left: Math.max(rect.left + window.scrollX, 12),
  };
}

function getEditorAnchor(elements: Element[]) {
  const rect = elements.at(-1)?.getBoundingClientRect();
  const top = rect ? rect.bottom + EDGE_GAP : window.innerHeight / 3;
  const maxTop = window.innerHeight - EDITOR_HEIGHT - EDGE_GAP;
  const maxLeft = window.innerWidth - EDITOR_WIDTH - EDGE_GAP;

  return {
    top: Math.max(EDGE_GAP, Math.min(top, maxTop)) + window.scrollY,
    left:
      Math.max(EDGE_GAP, Math.min(rect?.left ?? 0, maxLeft)) + window.scrollX,
  };
}

function createDraft(elements: Element[], path: string): AnnotationDraft {
  return {
    editorKey: crypto.randomUUID(),
    path,
    annotationId: null,
    selector: getElementsSelector(elements),
    label: describeElements(elements),
    note: '',
    createdAt: null,
    ...getEditorAnchor(elements),
  };
}

function createDraftFromAnnotation(
  annotation: FeedbackAnnotation,
  path: string,
  typed: FeedbackAnnotationDraft | undefined,
): AnnotationDraft {
  const { selector, label } = typed ?? annotation;

  return {
    editorKey: annotation.id,
    path,
    annotationId: annotation.id,
    selector,
    label,
    note: annotation.note,
    createdAt: annotation.createdAt,
    ...getEditorAnchor(findAnnotatedElements(selector)),
  };
}
