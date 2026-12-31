import { findSource } from '@texivora/editor-plugin/sources';
import {
  isPropLink,
  isValueLink,
  isValueSource,
  isWordLink,
  type PageAction,
  type ValueLink,
} from '@texivora/kernel';
import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useValueSources } from '../../../-hooks/value-sources';
import {
  editedTemplate,
  readProps,
  showsValues,
  type TemplatePart,
  templateParts,
  templateSource,
  tidyTemplate,
  type WordedNode,
  withTemplate,
} from '../../../-utils/text-template';
import { useComponentProps } from '../components/use-component-props';
import { useTextCaret } from './caret';
import { useLinkedValue } from './data';
import { LinkSelection } from './link-selection';
import { PropBadge } from './prop-badge';

/** Words selected in a text being edited, with what is around them. */
type SelectedWords = {
  before: TemplatePart[];
  words: string;
  after: TemplatePart[];
  box: DOMRect;
};

/**
 * Edits a text element where it sits on the canvas, with its own styles.
 * Linked values sit in it as chips that are moved and deleted whole. Plain
 * text starts selected, so typing replaces it; linked text starts with the
 * caret at its end. Selected words can be made a link, by
 * pointer or with Tab. Leaving the field or pressing Escape finishes, and keys
 * never reach canvas shortcuts while editing.
 */
export function TextEditor({
  node,
  keepsWords = false,
  onDone,
}: {
  node: Extract<WordedNode, { type: 'text' }>;
  /** Only lets words be made links. */
  keepsWords?: boolean | undefined;
  onDone: (node: WordedNode) => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const caret = useTextCaret();
  const { props } = useComponentProps();
  const sources = useValueSources();
  // What the field started with; its chips stand for these parts.
  const [template] = useState(() => editedTemplate(node));
  const linked = template.some((part) => typeof part !== 'string');
  const [selected, setSelected] = useState<SelectedWords | null>(null);

  /** The words selected now, unless values are among them or no link fits. */
  function selectedWords(element: HTMLElement): SelectedWords | null {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;

    if (
      !range ||
      range.collapsed ||
      !element.contains(range.commonAncestorContainer)
    ) {
      return null;
    }

    const before = document.createRange();
    const after = document.createRange();
    before.selectNodeContents(element);
    before.setEnd(range.startContainer, range.startOffset);
    after.selectNodeContents(element);
    after.setStart(range.endContainer, range.endOffset);

    const parts = readParts(range.cloneContents(), template);
    const words = templateSource(parts, []);
    const next = {
      before: readParts(before.cloneContents(), template),
      words,
      after: withoutLastBreak(readParts(after.cloneContents(), template)),
      box: range.getBoundingClientRect(),
    };
    const pieces = tidyTemplate([
      ...next.before,
      { words, action: { type: 'openUrl', url: '' } },
      ...next.after,
    ]).length;

    return words.trim() && !showsValues(parts) && pieces <= templateParts
      ? next
      : null;
  }

  const select = useEffectEvent(() => {
    // Focus in the link form leaves the words as they were chosen.
    if (field.current && document.activeElement === field.current) {
      setSelected(selectedWords(field.current));
    }
  });

  // React's own select event leaves out fields of only plain text.
  useEffect(() => {
    function changed() {
      select();
    }

    document.addEventListener('selectionchange', changed);

    return () => document.removeEventListener('selectionchange', changed);
  }, []);

  useEffect(() => {
    const element = field.current;

    if (!element) {
      return;
    }

    element.focus({ preventScroll: true });

    if (linked) {
      window.getSelection()?.collapse(element, element.childNodes.length);
    } else {
      window.getSelection()?.selectAllChildren(element);
    }
  }, [linked]);

  // React's own event for this tells only of typed characters.
  useEffect(() => {
    const element = field.current;

    if (!element || !keepsWords) {
      return;
    }

    function keep(event: InputEvent) {
      event.preventDefault();
    }

    element.addEventListener('beforeinput', keep);

    return () => element.removeEventListener('beforeinput', keep);
  }, [keepsWords]);

  function finish(element: HTMLElement) {
    const selection = window.getSelection();
    const focus = selection?.focusNode;
    const parts = withoutLastBreak(readParts(element, template));

    if (focus && element.contains(focus)) {
      const before = document.createRange();
      const after = document.createRange();
      before.selectNodeContents(element);
      before.setEnd(focus, selection.focusOffset);
      after.selectNodeContents(element);
      after.setStart(focus, selection.focusOffset);
      caret.current = {
        nodeId: node.id,
        before: readParts(before.cloneContents(), template),
        after: withoutLastBreak(readParts(after.cloneContents(), template)),
      };
    } else {
      caret.current = null;
    }

    save(parts);
  }

  function save(parts: TemplatePart[]) {
    // A prop can be typed by name, as `{First name}`.
    onDone(
      withTemplate(
        node,
        parts.flatMap((part) =>
          typeof part === 'string' ? readProps(part, props) : [part],
        ),
      ),
    );
  }

  function link({ before, words, after }: SelectedWords, action: PageAction) {
    caret.current = null;
    save([...before, { words, action }, ...after]);
  }

  return (
    <>
      <div
        ref={field}
        role='textbox'
        aria-label='Edit text'
        aria-multiline
        tabIndex={0}
        contentEditable='plaintext-only'
        suppressContentEditableWarning
        className='cursor-text whitespace-pre-wrap break-words outline-none select-text'
        onBlur={(event) => {
          // The link form is part of the editing.
          if (!event.relatedTarget?.closest('[data-link-selection]')) {
            finish(event.currentTarget);
          }
        }}
        onKeyDown={(event) => {
          event.stopPropagation();

          if (event.key === 'Escape') {
            event.preventDefault();
            event.currentTarget.blur();
          }

          if (event.key === 'Tab' && !event.shiftKey) {
            // The browser tells of a selection a moment after it is made.
            const words = selectedWords(event.currentTarget);

            if (words) {
              event.preventDefault();
              flushSync(() => setSelected(words));
              // Drawn outside the canvas, where Tab would miss it.
              document
                .querySelector<HTMLElement>('[data-link-selection] button')
                ?.focus();
            }
          }
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {template.map((part, index) =>
          typeof part === 'string' ? (
            part
          ) : (
            // Parts keep their place while the text is edited.
            <Fragment key={index}>
              {caretRoom}
              {isWordLink(part) && (
                <span className='underline' data-link-part={index}>
                  {part.words}
                </span>
              )}
              {isPropLink(part) && (
                <span contentEditable={false} data-value-part={index}>
                  <PropBadge
                    name={
                      props.find((item) => item.id === part.prop)?.name ??
                      'Missing prop'
                    }
                  />
                </span>
              )}
              {isValueLink(part) && <EditedValue index={index} link={part} />}
              {isValueSource(part) && (
                <EditedChip index={index}>
                  {findSource(sources, part)?.label ?? 'Missing plugin'}
                </EditedChip>
              )}
              {caretRoom}
            </Fragment>
          ),
        )}
      </div>
      {selected && (
        <LinkSelection
          box={selected.box}
          onLink={(action) => link(selected, action)}
          onLeave={() => field.current && finish(field.current)}
        />
      )}
    </>
  );
}

/**
 * A caret cannot rest beside a piece that cannot be edited at the start or
 * end of a field, so each chip has an invisible character on either side.
 * They are not part of the text.
 */
const caretRoom = '\u200B';

/** A linked value inside edited text: one piece, named by its column. */
function EditedValue({ index, link }: { index: number; link: ValueLink }) {
  const { column } = useLinkedValue(link);

  return (
    <EditedChip index={index}>{column?.name ?? 'Missing value'}</EditedChip>
  );
}

function EditedChip({ index, children }: { index: number; children: string }) {
  return (
    <span
      contentEditable={false}
      data-value-part={index}
      className='mx-px rounded-sm bg-primary/15 px-1 text-primary'
    >
      {children}
    </span>
  );
}

/** Reads edited text back into words and the values its chips stand for. */
function readParts(root: Node, template: TemplatePart[]) {
  const parts: TemplatePart[] = [];

  for (const child of root.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      parts.push((child.textContent ?? '').replaceAll(caretRoom, ''));
    } else if (child instanceof HTMLElement) {
      const part = child.dataset.valuePart;
      const linked = template[Number(child.dataset.linkPart)];

      if (part !== undefined) {
        const value = template[Number(part)];

        if (value !== undefined) {
          parts.push(value);
        }
      } else if (isWordLink(linked)) {
        parts.push({
          ...linked,
          words: templateSource(readParts(child, template), []),
        });
      } else if (child.tagName === 'BR') {
        parts.push('\n');
      } else {
        if (parts.length > 0) {
          parts.push('\n');
        }

        parts.push(...readParts(child, template));
      }
    }
  }

  return parts;
}

/** The line break a field keeps after its last line is not the text's. */
function withoutLastBreak(parts: TemplatePart[]) {
  const last = parts.at(-1);

  if (typeof last === 'string' && last.endsWith('\n')) {
    return [...parts.slice(0, -1), last.slice(0, -1)];
  }

  return parts;
}
