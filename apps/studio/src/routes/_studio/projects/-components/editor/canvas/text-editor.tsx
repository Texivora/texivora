import type { PageNode } from '@texivora/kernel';
import { useEffect, useRef } from 'react';

/**
 * Edits a text element where it sits on the canvas, with its own styles. All
 * of its text starts selected, so typing replaces it. Leaving the field or
 * pressing Escape finishes; keys never reach canvas shortcuts while editing.
 */
export function TextEditor({
  node,
  onDone,
}: {
  node: Extract<PageNode, { type: 'text' }>;
  onDone: (text: string) => void;
}) {
  const field = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = field.current;

    if (element) {
      element.focus({ preventScroll: true });
      window.getSelection()?.selectAllChildren(element);
    }
  }, []);

  return (
    <div
      ref={field}
      role='textbox'
      aria-label='Edit text'
      aria-multiline
      tabIndex={0}
      contentEditable='plaintext-only'
      suppressContentEditableWarning
      className='cursor-text whitespace-pre-wrap break-words outline-none select-text'
      onBlur={(event) =>
        onDone(event.currentTarget.innerText.replace(/\n$/, '').slice(0, 2000))
      }
      onKeyDown={(event) => {
        event.stopPropagation();

        if (event.key === 'Escape') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {node.text}
    </div>
  );
}
