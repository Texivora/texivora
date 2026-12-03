const FEEDBACK_UI_SELECTOR = '[data-feedback-ui]';
const SEPARATOR = ', ';

/** True for the feedback FAB, panel, editor, and pins, which annotation mode must ignore. */
function isFeedbackElement(element: Element) {
  return element.closest(FEEDBACK_UI_SELECTOR) !== null;
}

/**
 * Builds a selector that finds the element again on a later visit: it stops at
 * the nearest ancestor with a unique id, and otherwise walks up to `body` using
 * `tag:nth-of-type()` segments (plus `data-slot` when present, for readability).
 */
function getElementSelector(element: Element) {
  const segments: string[] = [];
  let current: Element | null = element;

  while (
    current &&
    current !== document.body &&
    current !== document.documentElement
  ) {
    if (current.id && hasUniqueId(current)) {
      segments.unshift(`#${CSS.escape(current.id)}`);

      return segments.join(' > ');
    }

    segments.unshift(getSelectorSegment(current));
    current = current.parentElement;
  }

  segments.unshift('body');

  return segments.join(' > ');
}

/** One selector per element. CSS.escape keeps the separator out of the selectors. */
function getElementsSelector(elements: Element[]) {
  return elements.map(getElementSelector).join(SEPARATOR);
}

function getSelectorSegment(element: Element) {
  const tag = element.tagName.toLowerCase();
  const slot = element.getAttribute('data-slot');
  const base = slot ? `${tag}[data-slot="${CSS.escape(slot)}"]` : tag;
  const parent = element.parentElement;

  if (!parent) {
    return base;
  }

  const sameTagSiblings = Array.from(parent.children).filter(
    (child) => child.tagName === element.tagName,
  );

  if (sameTagSiblings.length === 1) {
    return base;
  }

  return `${base}:nth-of-type(${sameTagSiblings.indexOf(element) + 1})`;
}

function hasUniqueId(element: Element) {
  return document.querySelectorAll(`#${CSS.escape(element.id)}`).length === 1;
}

/** The annotated elements that are on the page now. */
function findAnnotatedElements(selector: string) {
  return selector.split(SEPARATOR).flatMap((part) => {
    try {
      return document.querySelector(part) ?? [];
    } catch {
      return [];
    }
  });
}

function describeElements(elements: Element[]) {
  const [first] = elements;

  if (first && elements.length === 1) {
    return first === document.body ? 'Entire page' : describeElement(first);
  }

  return `${elements.length} elements: ${elements.map(describeElement).join(', ')}`;
}

function describeElement(element: Element) {
  const tag = element.tagName.toLowerCase();
  const text =
    element.getAttribute('aria-label') ??
    element.getAttribute('alt') ??
    element.textContent?.replace(/\s+/g, ' ').trim() ??
    '';

  if (!text) {
    return tag;
  }

  return `${tag} "${text.length > 60 ? `${text.slice(0, 57)}...` : text}"`;
}

export {
  describeElements,
  findAnnotatedElements,
  getElementsSelector,
  isFeedbackElement,
};
